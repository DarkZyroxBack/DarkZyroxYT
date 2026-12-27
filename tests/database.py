import subprocess, sys
from concurrent.futures import ThreadPoolExecutor

HOST = sys.argv[1]
OWNER, ALICE, BOB, FAKE = [f"00000000-0000-0000-0000-00000000000{i}" for i in range(1, 5)]
passed = failed = 0

def psql(sql, uid=None, role="authenticated"):
    pre = f"set test.uid='{uid or ''}'; set role {role};" if role else ""
    r = subprocess.run(["psql", "-h", HOST, "-p", "5499", "-U", "postgres", "-v", "ON_ERROR_STOP=1",
                        "-q", "-At", "-c", pre + sql], capture_output=True, text=True)
    return r.returncode == 0, (r.stdout + r.stderr).strip()

def su(sql):
    ok, out = psql(sql, role=None)
    assert ok, out
    return out

def check(name, cond, detail=""):
    global passed, failed
    if cond: passed += 1; print("PASS", name)
    else: failed += 1; print("FAIL", name, detail)

def works(name, sql, uid, expect=None):
    ok, out = psql(sql, uid)
    check(name, ok and (expect is None or out.splitlines()[-1] == expect), out)
    return out

def denied(name, sql, uid, role="authenticated"):
    ok, out = psql(sql, uid, role)
    changed = not ok or out in ("", "0", "f")
    check(name, changed, out)

coins = lambda u: int(su(f"select coins from profiles where id='{u}'"))

su(f"""insert into auth.users(id,email,email_confirmed_at) values
 ('{OWNER}','darkzyrox5@gmail.com',now()),('{ALICE}','alice@test.dev',now()),
 ('{BOB}','bob@test.dev',now()),('{FAKE}','new@test.dev',null)""")
check("wallet created on signup", su("select count(*) from profiles") == "4")

# fake submissions
denied("user cannot edit own coins", f"update profiles set coins=999999 where id='{ALICE}'", ALICE)
denied("user cannot insert transactions", f"insert into transactions(user_id,amount,balance_after,kind,description) values('{ALICE}',5,5,'x','x')", ALICE)
denied("user cannot call _credit", f"select _credit('{ALICE}',1000,'x','x')", ALICE)
denied("anon cannot claim", "select claim_daily()", None, "anon")
denied("unverified account cannot claim", "select claim_daily()", FAKE)
denied("user cannot admin_adjust", f"select admin_adjust('{ALICE}',1000,'x')", ALICE)
denied("user cannot read stats", "select admin_stats()", ALICE)
denied("user cannot change settings", "with u as (update settings set daily_amount=9999 returning 1) select count(*) from u", ALICE)
denied("user cannot create codes", "insert into redeem_codes(code,reward) values('HACK1',999)", ALICE)
denied("user cannot edit reward state", "update reward_state set daily_at=null", ALICE)
denied("user cannot see others' wallets", f"select count(*) from profiles where id='{BOB}'", ALICE)

# daily, including 10 parallel requests
with ThreadPoolExecutor(10) as ex:
    res = list(ex.map(lambda _: psql("select claim_daily()", ALICE), range(10)))
check("10 parallel daily claims pay once", sum(ok for ok, _ in res) == 1 and coins(ALICE) == 50, coins(ALICE))
su(f"update reward_state set daily_at=now()-interval '25 hours' where user_id='{ALICE}'")
works("daily again after 24h", "select claim_daily()", ALICE, "50")

# discord
denied("discord without visit", "select discord_claim()", ALICE)
works("discord start", "select discord_start()", ALICE)
denied("discord before 3s", "select discord_claim()", ALICE)
works("discord after 3s", "select pg_sleep(3.1); select discord_claim()", ALICE, "200")
denied("discord only once", "select discord_start(); select pg_sleep(3.1); select discord_claim()", ALICE)

# afk
sid = works("afk start", "select afk_start()", BOB)
works("afk instant beat pays 0", f"select afk_beat('{sid}')->>'awarded'", BOB, "0")
su(f"update reward_state set afk_seen=now()-interval '61 seconds' where user_id='{BOB}'")
works("afk one completed minute pays 10", f"select afk_beat('{sid}')->>'awarded'", BOB, "10")
su(f"update reward_state set afk_seen=now()-interval '1 hour' where user_id='{BOB}'")
works("afk long gap pays nothing", f"select afk_beat('{sid}')->>'awarded'", BOB, "0")
works("new afk session", "select afk_start()", BOB)
works("old afk tab is rejected", f"select afk_beat('{sid}')->>'active'", BOB, "false")

# redeem
works("owner creates code", "insert into redeem_codes(code,reward,max_uses) values('WELCOME',100,1)", OWNER)
with ThreadPoolExecutor(2) as ex:
    res = list(ex.map(lambda u: psql("select redeem(' welcome ')->>'ok'", u)[1], [ALICE, BOB]))
check("single-use code raced by two users pays once", sorted(res) == ["false", "true"], res)
for _ in range(10): psql("select redeem('NOPE')", BOB)
ok, out = psql("select redeem('NOPE')->>'message'", BOB)
check("code guessing is rate limited", "Too many" in out, out)

# linkvertise
works("owner creates offer", "insert into link_offers(title,url,reward,min_seconds) values('Offer','https://example.com/x',75,2)", OWNER)
oid = su("select id from link_offers"); tok = su("select token from link_secrets")
denied("user cannot read return token", "select count(*) from link_secrets", ALICE)
denied("user cannot read offer url directly", "select count(*) from link_offers", ALICE)
denied("complete without start", f"select link_complete('{tok}')", ALICE)
works("offer start", f"select link_start('{oid}')", ALICE, "https://example.com/x")
denied("completed too fast", f"select link_complete('{tok}')", ALICE)
before = coins(ALICE)
works("completion is pending", f"select pg_sleep(2.1); select link_complete('{tok}')", ALICE, "pending")
check("no coins before review", coins(ALICE) == before)
denied("duplicate pending claim", f"select link_start('{oid}'); select pg_sleep(2.1); select link_complete('{tok}')", ALICE)
rid = su("select id from reward_requests")
denied("user cannot approve own request", f"select admin_review({rid},true)", ALICE)
works("owner approves", f"select admin_review({rid},true)", OWNER)
denied("cannot approve twice", f"select admin_review({rid},true)", OWNER)
check("approval paid once", coins(ALICE) == before + 75)

# marketplace
res_id = works("owner adds resource", "insert into resources(title,kind,price,published) values('Pack','link',120,true) returning id", OWNER)
works("owner adds private link", f"insert into resource_links values('{res_id}','https://example.com/file')", OWNER)
su(f"insert into storage.objects values('resources','{res_id}/pack.zip')")
denied("link hidden before purchase", "select count(*) from resource_links", ALICE)
denied("file hidden before purchase", "select count(*) from storage.objects", ALICE)
before = coins(ALICE)
with ThreadPoolExecutor(5) as ex:
    list(ex.map(lambda _: psql(f"select buy_resource('{res_id}')", ALICE), range(5)))
check("5 parallel buys charge once", coins(ALICE) == before - 120, coins(ALICE))
works("link visible to buyer", "select count(*) from resource_links", ALICE, "1")
works("file visible to buyer", "select count(*) from storage.objects", ALICE, "1")
su(f"update profiles set coins=0 where id='{BOB}'")
denied("cannot buy without coins", f"select buy_resource('{res_id}')", BOB)

# owner
works("owner adjusts balance", f"select admin_adjust('{BOB}',500,'gift')", OWNER, "500")
denied("balance cannot go negative", f"select admin_adjust('{BOB}',-501,'x')", OWNER)
works("owner suspends user", f"select admin_set_banned('{BOB}',true)", OWNER)
denied("suspended user cannot claim", "select claim_daily()", BOB)
works("owner reads stats", "select admin_stats()->>'Users'", OWNER, "4")
check("ledger matches balance", su(f"select coalesce(sum(amount),0) from transactions where user_id='{ALICE}'") == str(coins(ALICE)))

ok, out = psql("select count(*) from resources", None, "anon")
check("visitor can browse the market", ok and out == "1", out)
ok, out = psql("select count(*) from purchases", None, "anon")
check("visitor sees no purchases", ok and out == "0", out)

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
