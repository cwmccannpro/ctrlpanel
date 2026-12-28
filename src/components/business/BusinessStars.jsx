/** A star rating drawn with icons, read out as "4 of 5 stars". */
export default function BusinessStars({ rating }) {
  const value = Math.round(Number(rating) || 0);
  if (!value) return null;
  return (
    <span className="biz-stars" role="img" aria-label={`${value} of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => <i key={n} className={`ti ${n <= value ? 'ti-star-filled' : 'ti-star'}`} aria-hidden="true" />)}
    </span>
  );
}
