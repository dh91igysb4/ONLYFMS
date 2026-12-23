// The same pocket-sized illustrations appear in the dock and panel headers.
const brass = '#f8ba55', ink = '#382f28', leather = '#b85b37', sea = '#58b9b3', paper = '#fff2c9'
const art = {
  rod: <><path d="M6 33 22 12Q29 3 34 9L33 23" fill="none" strokeWidth="2.3"/><path d="M4 32 13 20l4 3L8 36Z" fill={leather}/><circle cx="16" cy="27" r="4.5" fill={brass}/><circle cx="16" cy="27" r="1" fill={ink}/><path d="m16 20 7-9 3 2-8 9" fill={brass}/><path d="M30 23q3-8 6 0l-3 8Z" fill="#ed7250"/><path d="M31 24h4" stroke={paper}/></>,
  axe: <><path d="M5 32 25 5l5 3L10 36Z" fill={leather}/><path d="m15 5 16 10-4 7-15-9Z" fill={brass}/><path d="m25 13-5 8 7 10q9-4 10-13Z" fill="#91b1bc"/><path d="M26 28q6-3 8-9" stroke={paper} fill="none"/><path d="m17 8 5 3" stroke={paper}/></>,
  pick: <><path d="M5 32 25 5l5 3L10 36Z" fill={leather}/><path d="M6 6q25-4 30 24L23 17l-5-3Z" fill="#90b4c4"/><path d="M13 7q14 2 19 13" stroke={paper} fill="none"/><path d="m20 8 7 5-4 6-7-5Z" fill={brass}/></>,
  shovel: <><path d="m13 24 14-15 4 4-15 15Z" fill={leather}/><path d="M23 9q-1 8 8 8l6-6-8-8Zm5 1 2-2 3 3-2 2Z" fill={brass} fillRule="evenodd"/><path d="M14 17q-11 5-10 18 14 1 19-9Z" fill="#91b1bc"/><path d="M8 32q-1-7 6-11" fill="none" stroke={paper}/><path d="m18 21-6 6"/></>,
  bag: <><path d="M14 12C13 2 27 2 26 12" fill="none" strokeWidth="3"/><rect x="4" y="21" width="32" height="13" rx="4" fill={leather}/><rect x="8" y="9" width="24" height="27" rx="6" fill="#d47d43"/><path d="M8 19V14q0-6 7-6h10q7 0 7 6v5q-12 6-24 0Z" fill={brass}/><rect x="13" y="25" width="14" height="8" rx="2" fill="#eea861"/><rect x="18" y="17" width="4" height="7" rx="1" fill={paper}/><path d="M13 12h8" stroke={paper}/></>,
  gear: <><path d="M20 2v7m0 22v7"/><path d="M8 20a12 12 0 0 1 24 0Z" fill="#df7254"/><path d="M8 20a12 12 0 0 0 24 0Z" fill={paper}/><circle cx="20" cy="9" r="2.5" fill={brass}/><path d="M13 16q2-4 6-4" stroke={paper} fill="none"/></>,
  valley: <><path d="M8 16v17h24V16" fill={paper}/><path d="M26 10V5h5v11" fill={brass}/><path d="M3 17 20 4l17 13-3 4-14-10L6 21Z" fill="#df7254"/><path d="M15 33v-8a5 5 0 0 1 10 0v8" fill={sea}/><path d="M5 34h30" strokeWidth="3"/></>,
  map: <><path d="m3 9 11-4 12 4 11-4v25l-11 5-12-5-11 5Z" fill={paper}/><path d="M15 6v24l10 4V10Z" fill="#edca82" stroke="none"/><path d="M4 30q10-2 14-11t18-9" fill="none" stroke={sea} strokeWidth="4"/><path d="m23 20 7 6m0-6-7 6" stroke="#bd4c35" strokeWidth="3"/></>,
  challenges: <><rect x="7" y="6" width="26" height="30" rx="4" fill={leather}/><rect x="10" y="9" width="20" height="24" rx="2" fill={paper}/><path d="M14 11V6h3q3-6 6 0h3v5Z" fill={brass}/><path d="m14 21 4 4 8-9" stroke="#317e68" strokeWidth="3.5" fill="none"/><path d="M15 29h10" stroke={leather}/></>,
  dex: <><path d="M10 5h22v30H10q-5 0-5-5V10q0-5 5-5Z" fill={paper}/><path d="M10 5h23v23H10q-4 0-5 4V10q0-5 5-5Z" fill={sea}/><path d="M11 6v21"/><path d="M14 17q4-7 11-2l4-3v10l-4-3q-7 5-11-2Z" fill={paper}/><path d="M22 30v7l3-2 3 2v-7" fill="#e37352"/></>,
  coin: <><circle cx="20" cy="20" r="16" fill="#d48321"/><circle cx="20" cy="18" r="15" fill="#ffdb6f" stroke="#fff2b8"/><circle cx="20" cy="18" r="11" fill="#ffc044" stroke="#d48321"/><path d="m20 10 6 8-6 8-6-8Z" fill="#fff1a2" stroke="none"/></>,
  sun: <g stroke="#ffcd61" strokeWidth="3"><circle cx="20" cy="20" r="9" fill="#ffbd46"/><path d="M20 2v4m0 28v4M2 20h4m28 0h4M7 7l3 3m20 20 3 3M7 33l3-3m20-20 3-3"/></g>,
  night: <path d="M28 33C8 43-7 12 19 4Q11 24 33 26Z" fill={paper} stroke="none"/>,
  cloudy: <path d="M8 30C-2 29 1 16 9 17C12 3 31 6 31 19C40 18 41 30 31 30Z" fill="#c0d6e3"/>,
  fog: <path d="M6 10h25M10 17h26M4 24h26M11 31h23" stroke="#d6e9eb" strokeWidth="4"/>,
  rainbow: <g fill="none" strokeWidth="4"><path d="M3 30a17 17 0 0 1 34 0" stroke="#ff8874"/><path d="M7 30a13 13 0 0 1 26 0" stroke="#ffdf69"/><path d="M11 30a9 9 0 0 1 18 0" stroke="#74d9d3"/><path d="M15 30a5 5 0 0 1 10 0" stroke="#b398ff"/></g>,
  thunder: <g><path d="M9 22C0 22 4 9 12 12c4-14 19-8 18 1 9-1 10 10 1 10Z" fill="#a8b5d7"/><path d="M20 16h8l-6 9h5L13 38l5-11h-5Z" fill="#ffcf39"/></g>,
  drizzle: <g stroke="#badbf0"><path d="M8 22C0 21 4 10 12 12c4-14 19-8 18 1 9-1 10 10 2 10Z" fill="#d6edf1"/><path d="m14 29-1 2m12-2-1 2" strokeWidth="4"/></g>,
  downpour: <g stroke="#83c9fe"><path d="M7 18C0 17 5 7 12 10c4-13 19-8 18 1 10 0 10 8 2 8Z" fill="#8399bf"/><path d="m10 23-5 11m13-11-5 11m13-11-5 11m13-11-5 11" strokeWidth="3"/></g>,
  blizzard: <g stroke="#d6f7ff" strokeWidth="3"><path d="M26 6v26M15 12l22 14M15 26l22-14M2 10h8M6 19h10M1 28h9"/></g>,
  rain: <g stroke="#a4e0ff"><path d="M10 23C-1 22 4 10 11 12c4-14 19-8 18 1 9-1 10 10 2 10Z" fill="#e0f3ff"/><path d="m12 28-3 6m12-6-3 6m12-6-3 6" strokeWidth="3"/></g>,
  snow: <path d="M20 3v34M5 11l30 18M5 29l30-18M14 6l6 6 6-6M14 34l6-6 6 6M5 18l7-3-1-8M29 33l-1-8 7-3M5 22l7 3-1 8M29 7l-1 8 7 3" fill="none" stroke="#c2eeff" strokeWidth="3"/>,
  fish: <><path d="M4 20q9-15 23-4l9-6v20l-9-6Q13 35 4 20Z" fill="#ffb35c"/><path d="M18 13q-4 8 0 14" fill="none"/><circle cx="11" cy="19" r="1.3" fill={ink}/></>,
  talk: <path d="M5 8h30v21H18L9 36v-7H5ZM12 16h16m-16 6h9"/>,
  smile: <><circle cx="20" cy="20" r="16"/><path d="M14 16v2m12-2v2m-13 7q7 7 14 0"/></>,
  camera: <><path d="M4 12h8l3-5h10l3 5h8v20H4Z"/><circle cx="20" cy="21" r="6"/></>,
  expand: <path d="M5 15V5h10m10 0h10v10M5 25v10h10m10 0h10V25"/>,
  collapse: <path d="M5 14h9V5m12 0v9h9M5 26h9v9m12 0v-9h9"/>,
  left: <path d="M6 7v11h11M7 17a14 14 0 1 1 2 12"/>,
  right: <path d="M34 7v11H23m10-1a14 14 0 1 0-2 12"/>,
  menu: <path d="M6 10h28M6 20h28M6 30h28"/>,
  more: <path d="M6 20h.1m13.9 0h.1M34 20h.1" strokeWidth="6"/>,
  close: <path d="m9 9 22 22M9 31 31 9"/>,
}

export function HudIcon({ name }: { name: keyof typeof art }) {
  const line = ['talk', 'smile', 'camera', 'expand', 'collapse', 'left', 'right', 'menu', 'more', 'close'].includes(name)
  return <svg viewBox="0 0 40 40" width="24" height="24" aria-hidden="true" className="fv-icon"
    fill="none" stroke={line ? 'currentColor' : ink} strokeWidth={line ? 3 : 2} strokeLinecap="round" strokeLinejoin="round">{art[name]}</svg>
}

export function CoastBadge() {
  return <svg className="fv-coast" aria-hidden="true" viewBox="0 0 64 64" width="56" height="56">
    <circle cx="32" cy="32" r="30" fill="#f9d88c" stroke="#473626" strokeWidth="2"/>
    <circle cx="32" cy="32" r="26" fill="#87d9df" stroke="#fcf2c3" strokeWidth="2"/>
    <circle cx="44" cy="23" r="7.5" fill="#fff6be"/>
    <path fill="#fff7da" d="M8 29q2-6 6-4 5-10 10-1 5-1 5 5Z"/>
    <path fill="#437d62" d="M8 39q15-13 30-1l10-5 8 5-2 4H10Z"/>
    <g stroke="#633e30" strokeWidth="1.6" strokeLinejoin="round">
      <path d="M22 44l4-22h9l4 22Z" fill="#ffefcb"/>
      <path d="m24 33 12-5 1 6-14 5Z" fill="#d95b40" stroke="none"/>
      <path d="M25 23v-7h11v7ZM22 23h17" fill="#ffcc62"/>
      <path d="M22 16l8-6 9 6Z" fill="#df5c40"/>
      <path d="M16 44q11-8 26-2l7 4H17" fill="#846449"/>
    </g>
    <path fill="#2589a3" d="M8 40c14-6 29 7 48 0a25 25 0 0 1-48 0Z"/>
    <path d="M14 44q7-2 13 1m9 2q7 2 14-1m-24 5h6" fill="none" stroke="#b4f4eb" strokeLinecap="round" strokeWidth="2"/>
  </svg>
}
