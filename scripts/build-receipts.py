"""Score data/calls.json against hourly candles -> lib/receipts.json.
Touch rule: an 'above' call hits if any hourly high between the post and the deadline
reaches the strike ('below': any low). Open calls are not scored yet.
Calls already on the far side of the strike when posted are dropped (nothing to predict)."""
import json, datetime as dt
calls = json.load(open("data/calls.json"))
candles = json.load(open("data/candles-coinbase-1h.json"))
posts = json.load(open("data/posts.json"))
def ts(s): return int(dt.datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp())
def snowflake_ts(i): return ((int(i) >> 22) + 1288834974657) // 1000
now = int(dt.datetime.now(dt.timezone.utc).timestamp())
by = {}
for c in calls["calls"]:
    t0 = snowflake_ts(c["id"])
    dl = ts(c["deadline"]) if c.get("deadline") else t0 + c.get("window", 14) * 86400
    rows = [r for r in candles[c["asset"] + "-USD"] if t0 - 3600 < r[0] <= dl]
    first = rows[0] if rows else None
    spot0 = first[3] if first else None
    if spot0 and not c.get("open") and ((c["direction"] == "above" and spot0 >= c["strike"]) or (c["direction"] == "below" and spot0 <= c["strike"])):
        continue
    hi = max((r[2] for r in rows), default=None); lo = min((r[1] for r in rows), default=None)
    touched = hi is not None and ((c["direction"] == "above" and hi >= c["strike"]) or (c["direction"] == "below" and lo <= c["strike"]))
    if c.get("rule") == "close":
        result = "open" if dl > now else ("hit" if touched else "miss")  # settles on the deadline price
    elif touched:
        result = "hit"
    else:
        result = "open" if dl > now else "miss"
    k = "$" + (f"{c['strike']/1000:g}k" if c["strike"] >= 10000 else f"{c['strike']:,}")
    rec = {"id": c["id"] + c.get("suffix", ""), "postId": c["id"], "url": f"https://x.com/{c['handle']}/status/{c['id']}",
           "date": dt.datetime.fromtimestamp(t0, dt.timezone.utc).strftime("%b %d"), "postedAt": t0, "deadline": dl,
           "asset": c["asset"], "direction": c["direction"], "strike": c["strike"], "strikeText": k, "quote": c["quote"],
           "spotAtPost": spot0, "extreme": (hi if c["direction"] == "above" else lo), "result": result,
           "windowed": "window" in c}
    if result != "open": rec["closePrice"] = rec["extreme"]
    by.setdefault(c["handle"], []).append(rec)
callers = []
for h in calls["scanned"]:
    cs = sorted(by.get(h, []), key=lambda r: -r["postedAt"])
    scored = [x for x in cs if x["result"] in ("hit", "miss")]
    op = next((x for x in cs if x["result"] == "open"), None)
    p = posts.get(h, {})
    callers.append({"handle": h, "name": p.get("name"), "followers": p.get("followers"), "calls": cs, "scored": len(scored),
                    "hits": sum(1 for x in scored if x["result"] == "hit"), "pending": sum(1 for x in cs if x["result"] == "open"),
                    "openCall": ({"question": f"{op['asset']} {'<' if op['direction']=='below' else '>'} {op['strikeText']} by {dt.datetime.fromtimestamp(op['deadline'], dt.timezone.utc).strftime('%b %d')}",
                                  "url": op["url"], "asset": op["asset"], "direction": op["direction"], "strike": op["strike"], "deadline": op["deadline"], "market": None} if op else None)})
out = {"generatedAt": now, "callers": callers,
       "method": "Real posts from 17 CT accounts (X API, Sep 1 to Dec 4 2026). Each price call was read by hand. Hit = price touched the target before the deadline (undated calls: 14 days), checked on Coinbase hourly highs/lows because Pyth's history API now needs a key. Live Callout markets settle on Pyth."}
json.dump(out, open("lib/receipts.json", "w"), indent=1)
for c in callers: print(c["handle"], f"{c['hits']}/{c['scored']}", "open" if c["openCall"] else "", [x["result"] for x in c["calls"]])
