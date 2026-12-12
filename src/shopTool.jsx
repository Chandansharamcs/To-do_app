import { readCoinLog, summarise } from "./lib/coinlog.mjs";
import { istParts } from "./lib/ist.mjs";
import React, { useState } from "react";
import { sound } from "./sound.jsx";
import { useShop, purchase } from "./shopState.jsx";
import { FREEZE_PACKS, SHOP_THEMES, BUTTON_STYLES, MAX_FREEZES, FREEZE_MIN_STREAK, canBuy, ownsTheme, ownsButton } from "./lib/shop.mjs";

// SHOP (v92): coins buy streak freezes, whole theme sets and button styles.
// The wallet is the one the rest of the app already earns into; this tool only
// asks it to spend. Nothing here is a subscription, a timer or a loot box.

function CoinHistory({ coins }) {
  const log = readCoinLog().slice().reverse();
  const week = summarise(log, Date.now() - 7 * 864e5);
  const fmt = (t) => { const p = istParts(t); return `${p.date.slice(5)} ${String(p.h).padStart(2, "0")}:${String(p.m).padStart(2, "0")}`; };
  return (
    <div className="coin-hist">
      <div className="shop-hint">balance {coins}◉ · last 7 days: +{week.earned} / −{week.spent}</div>
      {log.length === 0 && <div className="shop-hint">nothing yet, complete something</div>}
      <ul className="rv-list">{log.slice(0, 40).map((e, i) => <li key={i}>{fmt(e.t)} <span style={{ color: e.n > 0 ? "var(--accent)" : "var(--danger)" }}>{e.n > 0 ? "+" : "−"}{Math.abs(e.n)}◉</span> {e.why}</li>)}</ul>
    </div>
  );
}

const TABS = [["freezes", "freezes"], ["themes", "theme sets"], ["buttons", "buttons"], ["history", "history"]];

/** A live mock of a theme/button style, scoped with inline custom properties so
 *  it never touches the real app's colours. */
function Preview({ theme, btn }) {
  const c = theme ? theme.colors : null;
  const vars = c ? {
    "--bg": c.bg, "--panel": c.panel, "--track": c.track, "--border": c.border, "--text": c.text, "--muted": c.muted,
    "--accent": c.accent, "--accent2": c.accent2, "--danger": c.danger, "--glow": c.glow,
    "--r-card": `${theme.shape.card}px`, "--r-btn": `${theme.shape.btn}px`, "--r-chip": `${theme.shape.chip}px`, "--border-w": `${theme.shape.border}px`,
    "--font-ui": theme.type.ui, "--font-mono": theme.type.mono,
  } : {};
  return (
    <div className="shop-pv" data-btn={btn} style={{ ...vars, fontFamily: "var(--font-ui)" }} aria-hidden="true">
      {c && (
        <div className="shop-pv-bar">
          {[c.bg, c.panel, c.track, c.accent, c.accent2, c.danger].map((x, i) => <i key={i} style={{ background: x, border: "1px solid " + c.border }} />)}
        </div>
      )}
      <div className="shop-pv-line">water the plants · 3 day streak</div>
      <div className="shop-pv-btns">
        <button type="button" tabIndex={-1} className="shop-btn">save</button>
        <button type="button" tabIndex={-1} className="shop-btn ghost">skip</button>
      </div>
    </div>
  );
}

function BuyButton({ item, shop, coins, spend, update, say }) {
  const [armed, setArmed] = useState(false);
  const chk = canBuy(shop, coins, item);
  const click = () => {
    if (!chk.ok) { sound.error(); say(chk.reason); return; }
    if (!armed) { setArmed(true); sound.click(); setTimeout(() => setArmed(false), 3000); return; }
    const r = purchase(item, coins, spend, update);
    setArmed(false);
    if (r.ok) { sound.success(); say(`bought ${item.name} for ${r.cost} ◉`); } else { sound.error(); say(r.reason || "could not buy that"); }
  };
  return (
    <button type="button" className={`shop-btn ${armed ? "confirm" : ""}`} onClick={click} disabled={!chk.ok && chk.reason === "already yours"}
      aria-label={`${armed ? "Confirm buying" : "Buy"} ${item.name} for ${item.price} coins`}>
      {armed ? `confirm ${item.price} ◉` : `${item.price} ◉`}
    </button>
  );
}

function ShopTool({ coins = 0, spend = () => {} }) {
  const [tab, setTab] = useState("freezes");
  const [msg, setMsg] = useState("");
  const [shop, update] = useShop();
  const say = (m) => { setMsg(m); };
  const equipTheme = (id) => { window.dispatchEvent(new CustomEvent("tasksh-set-theme", { detail: id })); sound.success(); say("theme applied"); };
  const equipBtn = (id) => { update((s) => ({ ...s, btn: id === "flat" ? "" : id })); sound.click(); say(id === "flat" ? "buttons follow the theme again" : "button style applied"); };
  const activeBtn = shop.btn || "";
  let activeTheme = "";
  try { activeTheme = localStorage.getItem("tasksh.theme.v1") || ""; } catch {}

  return (
    <div className="rem-wrap" role="region" aria-label="shop">
      <div className="shop-wallet">
        <span className="shop-coins" aria-label={`${coins} coins`}>{coins} ◉</span>
        <span className="shop-hint">earned by finishing quests, dailies and levelling up</span>
      </div>

      <div className="shop-tabs" role="tablist" aria-label="shop sections">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className="shop-tab" onClick={() => { setTab(id); setMsg(""); sound.click(); }}>{label}</button>
        ))}
      </div>

      {tab === "freezes" && (
        <>
          <div className="shop-wallet">
            <span className="shop-coins">❄ {shop.freezes}</span>
            <span className="shop-hint">
              in your bag (max {MAX_FREEZES}). The morning after a missed day, one is spent automatically to protect every streak of
              {" "}{FREEZE_MIN_STREAK}+ days. Your free built-in bridge is untouched.
            </span>
          </div>
          <div className="shop-grid">
            {FREEZE_PACKS.map((p) => {
              const item = { ...p, kind: "freeze" };
              return (
                <div key={p.id} className="shop-card">
                  <div className="shop-name">❄ {p.name}</div>
                  <div className="shop-blurb">{p.blurb}</div>
                  <div className="shop-row"><span className="shop-price">{p.count} for {p.price} ◉</span><BuyButton item={item} shop={shop} coins={coins} spend={spend} update={update} say={say} /></div>
                </div>
              );
            })}
          </div>
          {shop.protectedDays.length > 0 && <div className="shop-hint">days a freeze protected: {shop.protectedDays.slice(-6).join(" · ")}</div>}
        </>
      )}

      {tab === "themes" && (
        <div className="shop-grid">
          {SHOP_THEMES.map((t) => {
            const item = { ...t, kind: "theme" };
            const own = ownsTheme(shop, t.id);
            return (
              <div key={t.id} className={`shop-card ${activeTheme === t.id ? "active" : ""}`}>
                <Preview theme={t} btn={t.btn} />
                <div className="shop-name">{t.name}</div>
                <div className="shop-blurb">{t.blurb} · {BUTTON_STYLES.find((b) => b.id === t.btn).name.toLowerCase()} buttons</div>
                <div className="shop-row">
                  {own ? (
                    <button type="button" className="shop-btn" onClick={() => equipTheme(t.id)} disabled={activeTheme === t.id}>{activeTheme === t.id ? "in use" : "use"}</button>
                  ) : (
                    <><span className="shop-price">{t.price} ◉</span><BuyButton item={item} shop={shop} coins={coins} spend={spend} update={update} say={say} /></>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === "history" && <CoinHistory coins={coins} />}
      {tab === "buttons" && (
        <>
          <div className="shop-hint">A button style applies on top of any theme. “theme default” hands control back to whichever theme is active.</div>
          <div className="shop-grid">
            {BUTTON_STYLES.map((b) => {
              const own = ownsButton(shop, b.id);
              const inUse = (activeBtn || "flat") === b.id;
              const item = { ...b, kind: "btn" };
              return (
                <div key={b.id} className={`shop-card ${inUse ? "active" : ""}`}>
                  <Preview btn={b.id} />
                  <div className="shop-name">{b.id === "flat" ? "Theme default" : b.name}</div>
                  <div className="shop-blurb">{b.blurb}</div>
                  <div className="shop-row">
                    {own ? (
                      <button type="button" className="shop-btn" onClick={() => equipBtn(b.id)} disabled={inUse}>{inUse ? "in use" : "use"}</button>
                    ) : (
                      <><span className="shop-price">{b.price} ◉</span><BuyButton item={item} shop={shop} coins={coins} spend={spend} update={update} say={say} /></>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      <div className="shop-msg" role="status" aria-live="polite">{msg}</div>
    </div>
  );
}

export { ShopTool };
