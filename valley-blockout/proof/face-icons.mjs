// Line icons share one grid so the silhouette stays legible in the compact bar.
const paths={
  preset:'M9 3H5a2 2 0 0 0-2 2v4m12-6h4a2 2 0 0 1 2 2v4M3 15v4a2 2 0 0 0 2 2h4m12-6v4a2 2 0 0 1-2 2h-4M9 9v2m6-2v2m-7 3q4 5 8 0',
  shape:'M4.5 10C4.5 4.3 8 2 12 2s7.5 2.3 7.5 8c0 6.4-3 12-7.5 12s-7.5-5.6-7.5-12ZM9 10v1m6-1v1M10 16q2 1.3 4 0',
  hair:'M6 17Q1 14 4 7Q6 2 12 3Q20 1 21 10Q22 14 18 18L17 11Q14 10 12 7Q10 11 6 12ZM6 15Q12 27 18 15M8 8Q9 6 11 5',
  eyes:'M2 12Q12-2 22 12Q12 26 2 12ZM15.6 12a3.6 3.6 0 1 1-7.2 0a3.6 3.6 0 1 1 7.2 0Z',
  brows:'M2 10C4 6 6 6 10 8L10 10Q6 8 2 10ZM22 10C20 6 18 6 14 8L14 10Q18 8 22 10ZM3 15Q6 12 10 15M14 15Q18 12 21 15M7 15v1m10-1v1',
  nose:'M12 3Q12 10 8 14C6 17 7 19 12 19M15 18q4 0 2-3',
  mouth:'M2 12Q8 6 12 9Q16 6 22 12Q12 24 2 12ZM2 12Q12 15 22 12',
  extra:'M10.5 13a4.4 4.4 0 1 1-8.8 0a4.4 4.4 0 1 1 8.8 0ZM22.3 13a4.4 4.4 0 1 1-8.8 0a4.4 4.4 0 1 1 8.8 0ZM10.5 13q1.5-2 3 0M2 12l2-6m18 6-2-6',
  freckles:'M4 11h.5M7 9h.5m-.5 4h.5M20 11h-.5M17 9h-.5m.5 4h-.5M10 16q2 1.3 4 0',
  beard:'M3 7q1 7 5 5l4-2 4 2q4 2 5-5q1 14-9 14T3 7ZM9 14q3-1 6 0q-3 3-6 0Z',
  album:'M3 8h18v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM5 5h14M8 2h8M9 12h6',
  save:'M5 3h14v18l-7-5-7 5ZM9 9l2 2 4-4',
  coat:'M8 3q4 5 8 0l6 4-2 5-3-1v10H7V11l-3 1-2-5ZM12 6v15',
  left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',minus:'M5 12h14',plus:'M5 12h14M12 5v14',
  undo:'M8 4L3 9l5 5M3 9h12a5 5 0 0 1 0 10h-4',
  redo:'M16 4l5 5-5 5m5-5H9a5 5 0 0 0 0 10h4',
  turn:'M6 8C-1 10 1 16 12 16s13-6 6-8M9 12l4 4-4 4M12 4v4',
  dice:'M7 3h10q4 0 4 4v10q0 4-4 4H7q-4 0-4-4V7q0-4 4-4ZM7 7h1v1H7ZM16 16h1v1h-1ZM11.5 11.5h1v1h-1Z',
  download:'M12 3v12m-5-5 5 5 5-5M3 15v5h18v-5',
  reset:'M3 5v5h5M3 10a9 9 0 1 1 1 7',
  link:'M9 15l6-6m-5-2 2-2a5 5 0 0 1 7 7l-2 2M7 10l-2 2a5 5 0 0 0 7 7l2-2',
  walk:'M17 4a2 2 0 1 1-4 0a2 2 0 0 1 4 0ZM5 13l2-4 5-2 4 5h4M12 7l-2 7 5 3 1 5m-6-8-2 5-5 2',
  close:'M5 5l14 14m0-14L5 19'
}
export const icon=key=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[key]+'"/></svg>'
