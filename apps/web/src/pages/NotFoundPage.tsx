import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';
import { BrandMark } from '../components/Brand';
import { Button } from '../components/ui';

export function NotFoundPage() {
  return (
    <main className="grid min-h-dvh place-items-center bg-ink-950 px-5 py-12 text-center text-white">
      <div className="flex flex-col items-center">
        <BrandMark className="size-12" />
        <p className="mt-8 text-[11px] font-semibold tracking-[0.2em] text-spot-300 uppercase">
          Error 404
        </p>
        <p className="mt-2 text-7xl leading-none font-bold tracking-tight tabular-nums text-white sm:text-8xl">
          404
        </p>
        <h1 className="mt-4 text-xl font-semibold tracking-tight sm:text-2xl">
          Page not found
        </h1>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-white/65">
          The link may be broken or the page may have moved. Head back to browse upcoming events.
        </p>
        <Button asChild size="lg" className="mt-7 rounded-lg">
          <Link to="/">
            <ArrowLeft className="size-4" aria-hidden /> Back to events
          </Link>
        </Button>
      </div>
    </main>
  );
}
