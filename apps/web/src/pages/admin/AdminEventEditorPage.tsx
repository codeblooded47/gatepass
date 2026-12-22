import { ArrowUpRight, Power, RefreshCw, Send, Star } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import {
  Badge,
  Button,
  ErrorBanner,
  PageLoader,
  SuccessBanner,
} from '../../components/ui';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/ui/tabs';
import { PageHeader } from '../../layouts/AdminLayout';
import { ApiError, api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import type { AdminEventDetail } from '../../lib/types';
import { EventCategoriesPanel } from './EventCategoriesPanel';
import { EventDetailsForm } from './EventDetailsForm';
import { EventGatesPanel } from './EventGatesPanel';
import { EventStatusBadge } from './shared';

type Tab = 'details' | 'categories' | 'gates';

export function AdminEventEditorPage() {
  const { id } = useParams<{ id: string }>();
  if (!id) return <EventCreateView />;
  return <EventEditView key={id} id={id} />;
}

function EventCreateView() {
  const navigate = useNavigate();
  return (
    <>
      <PageHeader
        eyebrow="Create"
        title="New event"
        description="Fill in the basics now — you can add ticket categories, gates and fine-tune details after creating the draft."
        backTo={{ to: '/admin/events', label: 'Back to events' }}
      />
      <EventDetailsForm
        mode="create"
        onSaved={(created) =>
          navigate(`/admin/events/${created.id}`, {
            replace: true,
            state: { created: true },
          })
        }
      />
    </>
  );
}

function EventEditView({ id }: { id: string }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [event, setEvent] = useState<AdminEventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('details');
  const [actionBusy, setActionBusy] = useState<'publish' | 'deactivate' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // One-time success message after creating a new event.
  useEffect(() => {
    const state = location.state as { created?: boolean } | null;
    if (state?.created) {
      setNotice(
        'Event created as a draft. Add at least one ticket category and any gates you need, then publish it.',
      );
      navigate(location.pathname, { replace: true, state: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    api<AdminEventDetail>(`/admin/events/${id}`)
      .then((fresh) => {
        if (cancelled) return;
        setEvent(fresh);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoadError(err instanceof ApiError ? err.message : 'Could not load event');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id, reloadKey]);

  const refresh = useCallback(async () => {
    try {
      const fresh = await api<AdminEventDetail>(`/admin/events/${id}`);
      setEvent(fresh);
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'Could not refresh event data',
      );
    }
  }, [id]);

  const act = async (action: 'publish' | 'deactivate') => {
    setActionBusy(action);
    setActionError(null);
    setNotice(null);
    try {
      const fresh = await api<AdminEventDetail>(`/admin/events/${id}/${action}`, {
        method: 'POST',
      });
      setEvent(fresh);
      setNotice(
        action === 'publish'
          ? 'Event published — it is now live on the public events page.'
          : 'Event deactivated — it is now hidden from customers.',
      );
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'Could not update event status',
      );
    } finally {
      setActionBusy(null);
    }
  };

  if (loading && !event) {
    return (
      <>
        <PageHeader
          eyebrow="Edit event"
          title="Loading event…"
          backTo={{ to: '/admin/events', label: 'Back to events' }}
        />
        <PageLoader label="Loading event…" />
      </>
    );
  }

  if (loadError || !event) {
    return (
      <>
        <PageHeader
          eyebrow="Edit event"
          title="Event unavailable"
          backTo={{ to: '/admin/events', label: 'Back to events' }}
        />
        <div className="space-y-4">
          <ErrorBanner message={loadError ?? 'Event not found'} />
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setReloadKey((k) => k + 1)}>
              <RefreshCw className="size-4" aria-hidden /> Try again
            </Button>
            <Button variant="ghost" onClick={() => navigate('/admin/events')}>
              Back to events
            </Button>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="Edit event"
        title={event.title}
        badges={
          <>
            <EventStatusBadge status={event.status} />
            {event.isFeatured && (
              <Badge tone="spot">
                <Star className="size-3" aria-hidden /> Featured
              </Badge>
            )}
          </>
        }
        description={
          <>
            Starts {formatDateTime(event.startsAt)}
            {event.endsAt ? ` · Ends ${formatDateTime(event.endsAt)}` : ''}
            <span className="mt-1 block text-xs">
              Public link:{' '}
              <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-ink-800">
                /events/{event.slug}
              </span>
            </span>
          </>
        }
        backTo={{ to: '/admin/events', label: 'Back to events' }}
        actions={
          <>
            {event.status === 'PUBLISHED' && (
              <Button asChild variant="outline" size="sm">
                <Link to={`/events/${event.slug}`}>
                  View live <ArrowUpRight className="size-3.5" aria-hidden />
                </Link>
              </Button>
            )}
            {event.status !== 'PUBLISHED' ? (
              <Button
                size="sm"
                loading={actionBusy === 'publish'}
                disabled={actionBusy !== null}
                onClick={() => void act('publish')}
              >
                <Send className="size-3.5" aria-hidden />
                {event.status === 'DEACTIVATED' ? 'Publish again' : 'Publish event'}
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                loading={actionBusy === 'deactivate'}
                disabled={actionBusy !== null}
                onClick={() => void act('deactivate')}
              >
                <Power className="size-3.5" aria-hidden /> Deactivate
              </Button>
            )}
          </>
        }
      />

      <div className="mb-5 space-y-3">
        {notice && <SuccessBanner message={notice} />}
        {actionError && <ErrorBanner message={actionError} />}
      </div>

      <Tabs
        value={tab}
        onValueChange={(value) => {
          setTab(value as Tab);
          setActionError(null);
          setNotice(null);
        }}
        className="gap-4"
      >
        <TabsList className="h-auto w-full justify-start gap-1 overflow-x-auto rounded-xl bg-card p-1 shadow-hairline group-data-[orientation=horizontal]/tabs:h-auto [scrollbar-width:none] sm:w-fit">
          <TabsTrigger
            value="details"
            className="group/tab h-8 flex-none rounded-lg px-3.5 text-xs font-semibold text-muted-foreground data-[state=active]:bg-muted data-[state=active]:text-foreground data-[state=active]:shadow-none"
          >
            Details
          </TabsTrigger>
          <TabsTrigger
            value="categories"
            className="group/tab h-8 flex-none rounded-lg px-3.5 text-xs font-semibold text-muted-foreground data-[state=active]:bg-muted data-[state=active]:text-foreground data-[state=active]:shadow-none"
          >
            Categories
            <span className="ml-0.5 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-bold text-foreground/70 group-data-[state=active]/tab:bg-card">
              {event.ticketCategories.length}
            </span>
          </TabsTrigger>
          <TabsTrigger
            value="gates"
            className="group/tab h-8 flex-none rounded-lg px-3.5 text-xs font-semibold text-muted-foreground data-[state=active]:bg-muted data-[state=active]:text-foreground data-[state=active]:shadow-none"
          >
            Gates
            <span className="ml-0.5 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-bold text-foreground/70 group-data-[state=active]/tab:bg-card">
              {event.gates.length}
            </span>
          </TabsTrigger>
        </TabsList>

        <div className="pb-10">
          <TabsContent value="details">
            <EventDetailsForm
              key={event.id}
              event={event}
              mode="update"
              onSaved={(updated) => setEvent(updated)}
            />
          </TabsContent>
          <TabsContent value="categories">
            <EventCategoriesPanel event={event} onChanged={refresh} />
          </TabsContent>
          <TabsContent value="gates">
            <EventGatesPanel event={event} onChanged={refresh} />
          </TabsContent>
        </div>
      </Tabs>
    </>
  );
}
