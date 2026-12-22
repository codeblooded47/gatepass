import { Check, Plus, RotateCcw, Save, Trash2, Users } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import {
  Button,
  ErrorBanner,
  Field,
  Input,
  SuccessBanner,
  Textarea,
} from '../../components/ui';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/ui/card';
import { Checkbox } from '../../components/ui/checkbox';
import { Label } from '../../components/ui/label';
import { ApiError, api, apiUpload } from '../../lib/api';
import { toDateTimeLocal } from '../../lib/format';
import type { AdminEventDetail } from '../../lib/types';

interface ArtistRow {
  name: string;
  role: string;
  imageUrl: string;
}

interface FormValues {
  title: string;
  tagline: string;
  category: string;
  description: string;
  artists: ArtistRow[];
  venueName: string;
  venueAddress: string;
  city: string;
  startsAt: string;
  endsAt: string;
  doorsOpenAt: string;
  bannerUrl: string;
  isFeatured: boolean;
}

function initialValues(event?: AdminEventDetail): FormValues {
  return {
    title: event?.title ?? '',
    tagline: event?.tagline ?? '',
    category: event?.category ?? '',
    description: event?.description ?? '',
    artists:
      event?.artists?.map((a) => ({
        name: a.name,
        role: a.role ?? '',
        imageUrl: a.imageUrl ?? '',
      })) ?? [],
    venueName: event?.venueName ?? '',
    venueAddress: event?.venueAddress ?? '',
    city: event?.city ?? '',
    startsAt: toDateTimeLocal(event?.startsAt),
    endsAt: toDateTimeLocal(event?.endsAt),
    doorsOpenAt: toDateTimeLocal(event?.doorsOpenAt),
    bannerUrl: event?.bannerUrl ?? '',
    isFeatured: event?.isFeatured ?? false,
  };
}

const HTTP_URL = /^https?:\/\/\S+$/i;

export function EventDetailsForm({
  event,
  mode,
  onSaved,
}: {
  event?: AdminEventDetail;
  mode: 'create' | 'update';
  onSaved: (event: AdminEventDetail) => void;
}) {
  const [values, setValues] = useState<FormValues>(() => initialValues(event));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    setSaved(false);
    setValues((v) => ({ ...v, [key]: value }));
  };

  const setArtist = (index: number, patch: Partial<ArtistRow>) => {
    setSaved(false);
    setValues((v) => ({
      ...v,
      artists: v.artists.map((a, i) => (i === index ? { ...a, ...patch } : a)),
    }));
  };

  const buildPayload = (): Record<string, unknown> | string => {
    const title = values.title.trim();
    const description = values.description.trim();
    const venueName = values.venueName.trim();
    const venueAddress = values.venueAddress.trim();
    const city = values.city.trim();
    const tagline = values.tagline.trim();
    const category = values.category.trim();
    const bannerUrl = values.bannerUrl.trim();

    if (title.length < 3) return 'Title must be at least 3 characters.';
    if (description.length < 10) return 'Description must be at least 10 characters.';
    if (category && category.length > 40) return 'Category must be 40 characters or fewer.';
    if (venueName.length < 2) return 'Venue name is required.';
    if (venueAddress.length < 3) return 'Venue address is required.';
    if (city.length < 2) return 'City is required.';
    if (!values.startsAt) return 'Start date and time is required.';
    const startsAt = new Date(values.startsAt);
    if (Number.isNaN(startsAt.getTime())) return 'Start date and time is invalid.';
    const endsAt = values.endsAt ? new Date(values.endsAt) : null;
    if (endsAt && Number.isNaN(endsAt.getTime())) return 'End date is invalid.';
    if (endsAt && endsAt <= startsAt) return 'End date must be after the start date.';
    const doorsOpenAt = values.doorsOpenAt ? new Date(values.doorsOpenAt) : null;
    if (doorsOpenAt && Number.isNaN(doorsOpenAt.getTime())) {
      return 'Doors-open time is invalid.';
    }
    if (doorsOpenAt && doorsOpenAt > startsAt) {
      return 'Doors-open time must be at or before the start time.';
    }
    if (bannerUrl && !HTTP_URL.test(bannerUrl)) {
      return 'Banner URL must start with http:// or https://.';
    }

    const artists: Array<{ name: string; role?: string; imageUrl?: string }> = [];
    for (const [i, a] of values.artists.entries()) {
      const name = a.name.trim();
      const role = a.role.trim();
      const imageUrl = a.imageUrl.trim();
      if (!name && !role && !imageUrl) continue;
      if (!name) return `Artist #${i + 1}: name is required.`;
      if (imageUrl && !HTTP_URL.test(imageUrl)) {
        return `Artist #${i + 1}: image URL must start with http:// or https://.`;
      }
      artists.push({
        name,
        ...(role ? { role } : {}),
        ...(imageUrl ? { imageUrl } : {}),
      });
    }

    const optional = (value: string): string | null => (value.length > 0 ? value : null);

    return {
      title,
      description,
      venueName,
      venueAddress,
      city,
      startsAt: startsAt.toISOString(),
      artists,
      isFeatured: values.isFeatured,
      ...(mode === 'create'
        ? {
            ...(tagline ? { tagline } : {}),
            ...(category ? { category } : {}),
            ...(endsAt ? { endsAt: endsAt.toISOString() } : {}),
            ...(doorsOpenAt ? { doorsOpenAt: doorsOpenAt.toISOString() } : {}),
            ...(bannerUrl ? { bannerUrl } : {}),
          }
        : {
            tagline,
            category: optional(category),
            endsAt: endsAt ? endsAt.toISOString() : null,
            doorsOpenAt: doorsOpenAt ? doorsOpenAt.toISOString() : null,
            bannerUrl: optional(bannerUrl),
          }),
    };
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaved(false);
    const payload = buildPayload();
    if (typeof payload === 'string') {
      setError(payload);
      return;
    }
    setSaving(true);
    try {
      const result =
        mode === 'create'
          ? await api<AdminEventDetail>('/admin/events', { method: 'POST', body: payload })
          : await api<AdminEventDetail>(`/admin/events/${event?.id}`, {
              method: 'PATCH',
              body: payload,
            });
      setSaved(true);
      onSaved(result);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save the event.');
    } finally {
      setSaving(false);
    }
  };

  const [uploading, setUploading] = useState(false);

  const handleBannerUpload = async (file: File | null) => {
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await apiUpload<{ url: string; key: string }>(
        '/admin/uploads/image',
        formData,
      );
      set('bannerUrl', res.url);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Could not upload image.',
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4 sm:space-y-5">
      {error && <ErrorBanner message={error} />}
      {saved && mode === 'update' && <SuccessBanner message="Event details saved." />}

      <FormSection title="Basics" hint="What customers see first on the event page.">
        <Field label="Event title" htmlFor="ev-title" required className="sm:col-span-2">
          <Input
            id="ev-title"
            value={values.title}
            onChange={(e) => set('title', e.target.value)}
            required
            minLength={3}
            maxLength={120}
            placeholder="e.g. Spotlight Live 2026"
          />
        </Field>
        <Field label="Tagline" htmlFor="ev-tagline" hint="Short punchline (optional).">
          <Input
            id="ev-tagline"
            value={values.tagline}
            onChange={(e) => set('tagline', e.target.value)}
            maxLength={160}
            placeholder="One night. One stage."
          />
        </Field>
        <Field label="Category" htmlFor="ev-category" hint="e.g. Music, Comedy, Theatre.">
          <Input
            id="ev-category"
            value={values.category}
            onChange={(e) => set('category', e.target.value)}
            maxLength={40}
            placeholder="Music & Live"
          />
        </Field>
        <Field
          label="Description"
          htmlFor="ev-description"
          required
          hint={`${values.description.trim().length}/5000 characters (minimum 10).`}
          className="sm:col-span-2"
        >
          <Textarea
            id="ev-description"
            rows={5}
            value={values.description}
            onChange={(e) => set('description', e.target.value)}
            required
            minLength={10}
            maxLength={5000}
            placeholder="Tell guests what makes this event special…"
          />
        </Field>
      </FormSection>

      <FormSection
        title="Line-up"
        hint="Optional artists, bands or performers shown on the event page."
        aside={
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              set('artists', [...values.artists, { name: '', role: '', imageUrl: '' }])
            }
          >
            <Plus className="size-3.5" aria-hidden /> Add artist
          </Button>
        }
      >
        {values.artists.length === 0 ? (
          <div className="flex items-center gap-2.5 rounded-xl bg-tile px-4 py-3.5 text-xs text-muted-foreground sm:col-span-2">
            <Users className="size-4 shrink-0" aria-hidden />
            No artists added yet. Add performers to build the line-up.
          </div>
        ) : (
          <div className="space-y-3 sm:col-span-2">
            {values.artists.map((artist, index) => (
              <div
                key={index}
                className="grid gap-3.5 rounded-xl bg-tile p-3.5 min-[520px]:grid-cols-2 lg:grid-cols-[1.1fr_1fr_1.3fr_auto] lg:items-end lg:p-4"
              >
                <Field label="Name" htmlFor={`artist-name-${index}`} required>
                  <Input
                    id={`artist-name-${index}`}
                    value={artist.name}
                    maxLength={120}
                    placeholder="Artist or act"
                    onChange={(e) => setArtist(index, { name: e.target.value })}
                  />
                </Field>
                <Field label="Role" htmlFor={`artist-role-${index}`}>
                  <Input
                    id={`artist-role-${index}`}
                    value={artist.role}
                    maxLength={120}
                    placeholder="Headline Band"
                    onChange={(e) => setArtist(index, { role: e.target.value })}
                  />
                </Field>
                <Field label="Image URL (optional)" htmlFor={`artist-img-${index}`}>
                  <Input
                    id={`artist-img-${index}`}
                    value={artist.imageUrl}
                    maxLength={500}
                    placeholder="https://…"
                    onChange={(e) => setArtist(index, { imageUrl: e.target.value })}
                  />
                </Field>
                <Button
                  variant="danger-soft"
                  size="sm"
                  className="h-10 w-full justify-center text-destructive hover:bg-destructive/10 hover:text-destructive lg:h-9 lg:w-9 lg:px-0"
                  aria-label={`Remove artist ${index + 1}`}
                  title="Remove artist"
                  onClick={() =>
                    set(
                      'artists',
                      values.artists.filter((_, i) => i !== index),
                    )
                  }
                >
                  <Trash2 className="size-4" aria-hidden />
                  <span className="lg:hidden">Remove artist</span>
                </Button>
              </div>
            ))}
          </div>
        )}
      </FormSection>

      <FormSection title="Venue">
        <Field label="Venue name" htmlFor="ev-venue" required>
          <Input
            id="ev-venue"
            value={values.venueName}
            onChange={(e) => set('venueName', e.target.value)}
            required
            maxLength={120}
            placeholder="Grand Convention Arena"
          />
        </Field>
        <Field label="City" htmlFor="ev-city" required>
          <Input
            id="ev-city"
            value={values.city}
            onChange={(e) => set('city', e.target.value)}
            required
            maxLength={80}
            placeholder="Bengaluru"
          />
        </Field>
        <Field label="Full address" htmlFor="ev-address" required className="sm:col-span-2">
          <Input
            id="ev-address"
            value={values.venueAddress}
            onChange={(e) => set('venueAddress', e.target.value)}
            required
            maxLength={240}
            placeholder="12 MG Road, Central District"
          />
        </Field>
      </FormSection>

      <FormSection title="Schedule" hint="Times use your local timezone.">
        <Field label="Starts at" htmlFor="ev-starts" required>
          <Input
            id="ev-starts"
            type="datetime-local"
            value={values.startsAt}
            onChange={(e) => set('startsAt', e.target.value)}
            required
          />
        </Field>
        <Field label="Doors open at (optional)" htmlFor="ev-doors">
          <Input
            id="ev-doors"
            type="datetime-local"
            value={values.doorsOpenAt}
            onChange={(e) => set('doorsOpenAt', e.target.value)}
          />
        </Field>
        <Field
          label="Ends at (optional)"
          htmlFor="ev-ends"
          hint="Must be after the start time."
          className="sm:col-span-2 sm:max-w-xs"
        >
          <Input
            id="ev-ends"
            type="datetime-local"
            value={values.endsAt}
            onChange={(e) => set('endsAt', e.target.value)}
          />
        </Field>
      </FormSection>

      <FormSection title="Media & visibility">
        <Field
          label="Banner image (optional)"
          htmlFor="ev-banner"
          hint="Upload a JPG, PNG, WebP, or GIF (max 5 MB) to Cloudinary, or paste an https:// URL."
          className="sm:col-span-2"
        >
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="ev-banner"
              value={values.bannerUrl}
              onChange={(e) => set('bannerUrl', e.target.value)}
              maxLength={500}
              placeholder="https://images.example.com/banner.jpg"
              className="flex-1"
            />
            <label className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-input bg-background px-3.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted sm:h-9">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="sr-only"
                disabled={uploading}
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  void handleBannerUpload(file);
                  e.target.value = '';
                }}
              />
              {uploading ? 'Uploading…' : 'Upload image'}
            </label>
          </div>
          {values.bannerUrl.trim() && HTTP_URL.test(values.bannerUrl.trim()) && (
            <div className="mt-2.5 overflow-hidden rounded-xl border border-border bg-muted/40">
              <img
                src={values.bannerUrl.trim()}
                alt="Event banner preview"
                className="aspect-[16/7] w-full object-cover"
              />
            </div>
          )}
        </Field>
        <div className="flex items-start gap-3 rounded-xl bg-tile p-3.5 sm:col-span-2">
          <Checkbox
            id="ev-featured"
            checked={values.isFeatured}
            onCheckedChange={(checked) => set('isFeatured', checked === true)}
            className="mt-0.5 bg-card"
          />
          <div className="min-w-0">
            <Label
              htmlFor="ev-featured"
              className="cursor-pointer text-sm font-bold text-ink-950"
            >
              Feature this event
            </Label>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
              Featured events get the large hero card on the public events page.
            </p>
          </div>
        </div>
      </FormSection>

      <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:items-center sm:justify-end">
        {mode === 'update' && (
          <Button
            variant="ghost"
            className="w-full sm:w-auto"
            onClick={() => {
              setValues(initialValues(event));
              setError(null);
              setSaved(false);
            }}
            disabled={saving}
          >
            <RotateCcw className="size-4" aria-hidden /> Reset changes
          </Button>
        )}
        <Button type="submit" size="lg" loading={saving} className="w-full sm:w-auto">
          {mode === 'create' ? (
            <>
              <Check className="size-4" aria-hidden /> Create draft event
            </>
          ) : (
            <>
              <Save className="size-4" aria-hidden /> Save changes
            </>
          )}
        </Button>
      </div>
    </form>
  );
}

function FormSection({
  title,
  hint,
  aside,
  children,
}: {
  title: string;
  hint?: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className="gap-0 rounded-xl p-0">
      <CardHeader className="flex flex-wrap items-start justify-between gap-3 px-5 pt-4 pb-0 sm:px-5 sm:pt-5">
        <div className="min-w-0 flex-1 basis-56">
          <CardTitle className="text-sm font-bold tracking-tight text-foreground">
            {title}
          </CardTitle>
          {hint && (
            <CardDescription className="mt-0.5 text-[11px] leading-relaxed">
              {hint}
            </CardDescription>
          )}
        </div>
        {aside}
      </CardHeader>
      <CardContent className="grid gap-4 px-5 pt-4 pb-5 sm:grid-cols-2">
        {children}
      </CardContent>
    </Card>
  );
}
