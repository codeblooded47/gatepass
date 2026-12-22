import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';
import { BrandMark } from '../components/Brand';
import { Button } from '../components/ui';

export function NotFoundPage() {
  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden bg-ink-950 px-5 py-12 text-center text-white">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 h-[30rem] w-[36rem] -translate-x-1/2 rounded-full bg-spot-500/20 blur-[110px]"
      />
      <div className="relative flex flex-col items-center">
        <BrandMark className="size-14" />
        <p className="mt-8 text-[11px] font-bold tracking-[0.24em] text-spot-300 uppercase">
          Error 404
        </p>
        <p className="brand-gradient-text mt-2 text-7xl leading-none font-extrabold tracking-tighter sm:text-8xl">
          404
        </p>
        <h1 className="mt-4 text-2xl font-extrabold tracking-tight sm:text-3xl">
          This page missed the show
        </h1>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-white/55">
          The link may be broken or the page may have moved. The stage is still
          open — head back and find your next night out.
        </p>
        <Button asChild size="lg" className="mt-7">
          <Link to="/">
            <ArrowLeft className="size-4" aria-hidden /> Back to Spotlight
          </Link>
        </Button>
      </div>
    </main>
  );
}
