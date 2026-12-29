import mark from '../../assets/brand/velvet-ox-small.svg';

export default function Brand({ href = '#top' }) {
  return (
    <a className="lp-brand" href={href} aria-label="Velvet Ox, back to top">
      <img src={mark} width="744" height="752" alt="" /><span>Velvet Ox</span>
    </a>
  );
}
