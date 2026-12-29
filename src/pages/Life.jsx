import { Link } from 'react-router-dom';
import { lifePages } from '../lib/velvetNavigation.js';

export default function Life() {
  return <section className="vx-page"><h1>Life</h1><nav className="vx-sheet">{lifePages.map(page =>
    <Link className="vx-row" key={page.to} to={page.to}><i className={'ti ' + page.icon} /> {page.label}</Link>)}</nav></section>;
}
