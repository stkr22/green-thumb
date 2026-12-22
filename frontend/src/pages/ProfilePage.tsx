import { useState } from 'react';
import { Link } from 'react-router';
import { BellRing, ChevronRight, Copy, LogOut, MapPin, Send, Smartphone, Sprout } from 'lucide-react';

import { logoutUrl } from '../api/client';

import {
  useAuthSessions,
  useMe,
  useMintApiToken,
  useRevokeAuthSession,
  useTestNotification,
  useUpdateMe,
} from '../api/hooks/useProfile';
import { useDevicePush, usePushPublicKey, useSubscribePush, useUnsubscribePush } from '../api/hooks/usePush';
import type { AuthSessionRead, UserRead } from '../api/types';
import { useConfirm } from '../components/Confirm';
import { Field } from '../components/Field';
import { useToast } from '../components/Toast';
import { formatDate, formatDaysAgo } from '../lib/dates';
import { PushPermissionError, pushSupported } from '../lib/push';

function DevicePushToggle({ vapidKey }: { vapidKey: string }) {
  const { data: subscribed, isPending } = useDevicePush(vapidKey);
  const subscribePush = useSubscribePush(vapidKey);
  const unsubscribePush = useUnsubscribePush(vapidKey);
  const { notify } = useToast();

  if (isPending) return null;
  if (subscribed) {
    return (
      <button
        type="button"
        className="btn-secondary"
        disabled={unsubscribePush.isPending}
        onClick={() =>
          unsubscribePush.mutate(undefined, { onSuccess: () => notify('Push notifications disabled on this device') })
        }
      >
        Disable on this device
      </button>
    );
  }
  return (
    <button
      type="button"
      className="btn-primary"
      disabled={subscribePush.isPending}
      onClick={() =>
        subscribePush.mutate(undefined, {
          onSuccess: () => notify('Push notifications enabled on this device'),
          onError: (error) =>
            notify(
              error instanceof PushPermissionError
                ? 'Could not enable push: notification permission was denied'
                : `Could not enable push: ${error.message}`,
              'error',
            ),
        })
      }
    >
      <BellRing className="h-4 w-4" />
      Enable on this device
    </button>
  );
}

function DevicePushSection() {
  const { data: publicKey } = usePushPublicKey();
  // Server has no VAPID key or the browser can't do push: nothing to offer.
  if (!publicKey?.key || !pushSupported()) return null;

  return (
    <div className="mb-5 rounded-2xl bg-canvas p-4">
      <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold">
        <Smartphone className="h-4 w-4 text-fern" />
        Push notifications on this device
      </h3>
      <p className="mb-3 text-xs text-muted">
        Native notifications without ntfy, straight to this browser or installed app. On iPhone, add the
        app to your home screen first.
      </p>
      <DevicePushToggle vapidKey={publicKey.key} />
    </div>
  );
}

// Keyed on the saved value by the parent, so it re-initialises when the server
// value changes instead of copying it into state with an effect.
function TopicOverrideForm({ me }: { me: UserRead }) {
  const updateMe = useUpdateMe();
  const { notify } = useToast();
  const [topicOverride, setTopicOverride] = useState(me.ntfy_topic_override ?? '');

  return (
    <form
      className="mb-4"
      onSubmit={(event) => {
        event.preventDefault();
        updateMe.mutate(
          { ntfy_topic_override: topicOverride.trim() || null },
          { onSuccess: () => notify('Notification settings saved') },
        );
      }}
    >
      <Field label="ntfy topic override">
        {(id) => (
          <div className="flex gap-2">
            <input
              id={id}
              className="input-base max-w-xs"
              placeholder="Default topic when empty"
              value={topicOverride}
              onChange={(event) => setTopicOverride(event.target.value)}
            />
            <button type="submit" className="btn-secondary" disabled={updateMe.isPending}>
              Save
            </button>
          </div>
        )}
      </Field>
    </form>
  );
}

function SessionList({ label, sessions, revokeHint }: { label: string; sessions: AuthSessionRead[]; revokeHint: string }) {
  const revoke = useRevokeAuthSession();
  const confirm = useConfirm();
  const { notify } = useToast();

  return (
    <ul aria-label={label} className="divide-y divide-line">
      {sessions.map((session) => (
        <li key={session.id} className="flex items-center gap-3 py-3">
          <div className="min-w-0 flex-1">
            <p className="font-semibold break-words">{session.label}</p>
            <p className="text-sm text-muted">
              Last used {formatDaysAgo(session.last_used_at)} · Expires {formatDate(session.expires_at)}
            </p>
          </div>
          {session.current ? (
            <span className="text-sm text-muted">This device</span>
          ) : (
            <button
              type="button"
              className="btn-secondary"
              aria-label={`Revoke ${session.label}`}
              disabled={revoke.isPending}
              onClick={async () => {
                const confirmed = await confirm({
                  title: `Revoke ${session.label}?`,
                  message: revokeHint,
                  confirmLabel: 'Revoke',
                });
                if (confirmed) revoke.mutate(session.id, { onSuccess: () => notify(`${session.label} revoked`) });
              }}
            >
              Revoke
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

function SignedInDevices() {
  const { data: sessions = [] } = useAuthSessions();
  return (
    <section className="card p-5 sm:p-6">
      <h2 className="section-title mb-1">Signed-in devices</h2>
      <p className="mb-2 text-sm text-muted">Browsers and installed apps that are signed in to your account.</p>
      <SessionList
        label="Signed-in devices"
        sessions={sessions.filter((session) => session.kind === 'browser')}
        // Without the second step the provider would sign the device straight back in.
        revokeHint="It is signed out of Green Thumb right away. If the device is lost, also end its session with your sign-in provider, or it may be able to sign in again without a password."
      />
    </section>
  );
}

function ApiTokens() {
  const { data: sessions = [] } = useAuthSessions();
  const mintApiToken = useMintApiToken();
  const { notify } = useToast();
  const [name, setName] = useState('');
  const [apiToken, setApiToken] = useState('');

  return (
    <section className="card p-5 sm:p-6">
      <h2 className="section-title mb-1">API tokens</h2>
      <p className="mb-2 text-sm text-muted">
        For scripts that call the API without a browser. Valid for 90 days. Send one as{' '}
        <code>Authorization: Bearer &lt;token&gt;</code>.
      </p>
      <SessionList
        label="API tokens"
        sessions={sessions.filter((session) => session.kind === 'api')}
        revokeHint="Anything still using this token loses access right away."
      />

      <form
        className="mt-3"
        onSubmit={(event) => {
          event.preventDefault();
          mintApiToken.mutate(
            { name },
            {
              onSuccess: (res) => {
                setApiToken(res.token);
                setName('');
              },
            },
          );
        }}
      >
        <Field label="Token name">
          {(id) => (
            <div className="flex gap-2">
              <input
                id={id}
                className="input-base max-w-xs"
                placeholder="What will use it?"
                required
                pattern=".*\S.*"
                maxLength={100}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
              <button type="submit" className="btn-secondary" disabled={mintApiToken.isPending}>
                Generate token
              </button>
            </div>
          )}
        </Field>
      </form>

      {apiToken && (
        <div className="mt-4 rounded-2xl bg-canvas p-4">
          <p className="mb-2 text-sm">Copy the new token now. It won&apos;t be shown again.</p>
          <div className="flex gap-2">
            <input className="input-base font-mono sm:text-xs" aria-label="New API token" readOnly value={apiToken} />
            <button
              type="button"
              className="btn-secondary"
              onClick={() =>
                // Clipboard access fails on plain http and in some embedded
                // browsers; only claim success once it actually happened.
                navigator.clipboard.writeText(apiToken).then(
                  () => notify('Token copied'),
                  () => notify('Copy failed: select the token and copy it manually', 'error'),
                )
              }
            >
              <Copy className="h-4 w-4" />
              Copy
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

export function ProfilePage() {
  const { data: me } = useMe();
  const updateMe = useUpdateMe();
  const testNotification = useTestNotification();
  const { notify } = useToast();

  // App only renders routes once the session probe (the same query) succeeded.
  if (!me) return null;

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4 sm:gap-6">
      <h1 className="page-title">Profile</h1>

      {/* Phones have no sidebar: the set-up pages and signing out live here. */}
      <nav aria-label="Library" className="card overflow-hidden md:hidden">
        <ul className="divide-y divide-line">
          {[
            { to: '/species', label: 'Species', hint: 'Care guides and default reminders', icon: Sprout },
            { to: '/locations', label: 'Locations', hint: 'Rooms and spots your plants live in', icon: MapPin },
          ].map(({ to, label, hint, icon: Icon }) => (
            <li key={to}>
              <Link to={to} className="flex items-center gap-3 px-5 py-3.5 hover:bg-sunken">
                <Icon className="h-5 w-5 text-fern" />
                <span className="flex-1">
                  <span className="block font-semibold">{label}</span>
                  <span className="block text-sm text-muted">{hint}</span>
                </span>
                <ChevronRight className="h-4 w-4 text-faint" />
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className="card p-5 sm:p-6">
        <h2 className="section-title mb-4">Account</h2>
        <dl className="grid grid-cols-[7rem_1fr] gap-y-2 text-sm">
          <dt className="text-muted">Display name</dt>
          <dd className="min-w-0 break-words">{me.display_name}</dd>
          <dt className="text-muted">Email</dt>
          <dd className="min-w-0 break-words">{me.email}</dd>
        </dl>
        <p className="mt-3 text-xs text-faint">Name and email come from your sign-in provider.</p>
        <a href={logoutUrl()} className="btn-secondary mt-4">
          <LogOut className="h-4 w-4" />
          Sign out
        </a>
      </div>

      <div className="card p-5 sm:p-6">
        <h2 className="section-title mb-4">Notifications</h2>
        <DevicePushSection />
        <label className="mb-4 flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={me.ntfy_enabled}
            onChange={(event) =>
              updateMe.mutate(
                { ntfy_enabled: event.target.checked },
                { onSuccess: () => notify('Notification settings saved') },
              )
            }
          />
          Send me ntfy push notifications for overdue reminders
        </label>

        <TopicOverrideForm key={me.ntfy_topic_override ?? ''} me={me} />

        <button
          type="button"
          className="btn-secondary"
          disabled={testNotification.isPending}
          onClick={() =>
            testNotification.mutate(undefined, { onSuccess: () => notify('Test notification sent') })
          }
        >
          <Send className="h-4 w-4" />
          Send test notification
        </button>
      </div>

      <SignedInDevices />
      <ApiTokens />
    </div>
  );
}
