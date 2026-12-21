const paths = {
  Dashboard: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  Projects: 'M3 7V5a1 1 0 0 1 1-1h6l2 3h8a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z M3 10h18',
  Habits: 'M2 13h5l4-10 4 18 3-8h4',
  calendar: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z M3 10h18M8 3v4m8-4v4',
  reset: 'M3 4v6h6M3 10a9 9 0 1 1 1 7',
  tasks: 'M3 6l2 2 4-5M12 6h9M3 13l2 2 4-5m3 3h9M3 20l2 2 4-5m3 3h9',
  tick: 'M5 12l4.5 4.5L19 7',
  plus: 'M12 5v14M5 12h14',
  next: 'M9 5l7 7-7 7',
  enter: 'M20 5v9H4m5-5-5 5 5 5',
};

export default function DemoIcon({ name }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}
