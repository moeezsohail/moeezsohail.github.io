import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="intro">
      <h1>Page not found</h1>
      <p>There is nothing at this address.</p>
      <div className="row">
        <Link className="intro-link primary" href="/">
          Back to the desktop
        </Link>
      </div>
    </div>
  );
}
