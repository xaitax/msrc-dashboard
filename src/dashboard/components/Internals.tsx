import { Fragment } from "preact";
import { useCallback, useEffect, useState } from "preact/hooks";
import type { PortalSettings } from "../../core/portalConfig";
import { publicCveUrl } from "../../core/publicCves";
import { errorText } from "../../shared/protocol";
import { API_ROOT } from "../../shared/urls";
import type { PortalInternals } from "../portalInfo";

// A look under the portal's hood: what msrc.microsoft.com publishes about
// itself to every visitor. Read without the researcher's session; nothing on
// this page is specific to an account.

interface Props {
  loadSettings: () => Promise<PortalSettings>;
  loadInternals: () => Promise<PortalInternals>;
}

type Loaded<T> = { ok: true; v: T } | { ok: false; error: string } | null;

const settle = <T,>(p: Promise<T>): Promise<Loaded<T>> => p.then((v) => ({ ok: true as const, v })).catch((e) => ({ ok: false as const, error: errorText(e) }));

const percent = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 6 });

export function InternalsPage({ loadSettings, loadInternals }: Props) {
  const [settings, setSettings] = useState<Loaded<PortalSettings>>(null);
  const [internals, setInternals] = useState<Loaded<PortalInternals>>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setBusy(true);
    setSettings(null);
    setInternals(null);
    void Promise.all([settle(loadSettings()).then(setSettings), settle(loadInternals()).then(setInternals)]).finally(() => setBusy(false));
  }, [loadSettings, loadInternals]);
  useEffect(load, [load]);

  const s = settings?.ok ? settings.v : null;
  const x = internals?.ok ? internals.v : null;
  const c = s?.classifier;
  // A flag may be described by the current build without a published value.
  const values = new Map(s?.flags.map(({ key, value }) => [key, value]));
  const described = Object.keys(x?.flagInfo ?? {});
  const flagKeys = [...new Set([...values.keys(), ...described])].sort();

  return (
    <main class="page page--narrow internals">
      <header class="page__head">
        <h1 class="page__title">Portal internals</h1>
        <p class="page__lead">
          The dashboard reads public settings and scripts from msrc.microsoft.com without using your sign-in.
          These values can differ from what applies to your account.
        </p>
        <button type="button" class="btn" onClick={load} disabled={busy}>
          {busy ? "Loading…" : "Reload"}
        </button>
      </header>

      {settings && !settings.ok && <p class="is-err">Couldn’t load settings. {settings.error}</p>}

      {c && (
        <section class="int">
          <h2>AI classification settings</h2>
          <p class="int__lead">MSRC includes “Close” in some category names. The settings alone don’t establish when a report is closed.</p>
          <dl class="int__facts">
            <div>
              <dt>Deployment name</dt>
              <dd>{c.deployment ?? "—"}</dd>
            </div>
            <div>
              <dt>Reasoning effort</dt>
              <dd>{c.reasoningEffort ?? "—"}</dd>
            </div>
            <div>
              <dt>Confidence threshold</dt>
              <dd>{c.confidenceThreshold !== null ? percent.format(c.confidenceThreshold) : "—"}</dd>
            </div>
            <div>
              <dt>Endpoints</dt>
              <dd>
                {c.endpoints.length
                  ? c.endpoints.map((e) => (
                      <code key={e} class="block">
                        {e}
                      </code>
                    ))
                  : "—"}
              </dd>
            </div>
          </dl>
          <table class="int__table">
            <thead>
              <tr>
                <th>Category</th>
                <th>Enabled</th>
              </tr>
            </thead>
            <tbody>
              {c.categories.map((k) => (
                <tr key={k.name} class={k.enabled === false ? "is-off" : ""}>
                  <td>{k.name}</td>
                  <td>{k.enabled === null ? "Unknown" : k.enabled ? "Yes" : "No"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section class="int">
        <h2>Environments</h2>
        <p class="int__lead">Configurations found in the portal scripts. The label marks the API address used by this dashboard.</p>
        {internals && !internals.ok && <p class="is-err">{internals.error}</p>}
        {!internals && <p class="muted">Reading the portal's scripts…</p>}
        {x && !x.environments.length && <p class="muted">Couldn’t identify any configurations in this build.</p>}
        {x && (
          <>
            <div class="int__envs">
              {x.environments.map((e) => (
                <div key={`${e.apiRoot}|${e.clientId}|${e.signInPolicy}`} class="int__env">
                  <p class="int__env-head">
                    <code>{e.apiRoot}</code>
                    {e.apiRoot === API_ROOT && <span class="int__tag">Dashboard API</span>}
                  </p>
                  <dl>
                    <dt>Sign-in policy</dt>
                    <dd>{e.signInPolicy ?? "—"}</dd>
                    <dt>Client ID</dt>
                    <dd>
                      <code>{e.clientId ?? "—"}</code>
                    </dd>
                    <dt>Telemetry key</dt>
                    <dd>
                      <code>{e.insightsKey ?? "—"}</code>
                    </dd>
                    <dt>Support mailbox</dt>
                    <dd>{e.supportEmail ?? "—"}</dd>
                  </dl>
                </div>
              ))}
            </div>
            {x.apiHosts.length > 0 && (
              <>
                <h3>API hosts listed in the scripts</h3>
                <ul class="int__hosts">
                  {x.apiHosts.map((h) => (
                    <li key={h}>
                      <code>{h}</code>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </section>

      {flagKeys.length > 0 && (
        <section class="int">
          <h2>Feature flags</h2>
          <p class="int__lead">
            {s && <>Published values ({values.size}). Role and access lists show counts only. </>}
            {x && (described.length ? <>Script descriptions ({described.length}).</> : "Couldn’t read flag descriptions from the scripts.")}
          </p>
          <table class="int__table int__table--flags">
            <thead>
              <tr>
                <th>Flag</th>
                {s && <th>Public value</th>}
                {described.length > 0 && <th>MSRC description</th>}
              </tr>
            </thead>
            <tbody>
              {flagKeys.map((key) => {
                const info = x?.flagInfo[key];
                return (
                  <tr key={key}>
                    <td>
                      <code>
                        {key.split("_").map((part, i) => (
                          <Fragment key={i}>
                            {i > 0 && (
                              <>
                                _<wbr />
                              </>
                            )}
                            {part}
                          </Fragment>
                        ))}
                      </code>
                    </td>
                    {s && <td class="int__value">{values.has(key) ? values.get(key) || "Empty" : <span class="muted">Not published</span>}</td>}
                    {described.length > 0 && <td class="int__description">{info ? <><strong>{info.label}</strong> {info.description}</> : "—"}</td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      {s && s.serverFlags.length > 0 && (
        <section class="int">
          <h2>Feature management</h2>
          <p class="int__lead">Switches listed in the public settings file. Separate conditions can affect rollout.</p>
          <ul class="int__switches">
            {s.serverFlags.map((f) => (
              <li key={f.id} class={f.enabled === null ? "" : f.enabled ? "is-on" : "is-off"}>
                <code>{f.id}</code> <span>{f.enabled === null ? "unknown" : f.enabled ? "on" : "off"}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {s && s.exploited.length > 0 && (
        <section class="int">
          <h2>Marked as actively exploited</h2>
          <p class="int__lead">CVEs highlighted in the public settings for the Security Update Guide. The list may be incomplete.</p>
          <ul class="int__hosts">
            {s.exploited.map((cve) => (
              <li key={cve}>
                <a href={publicCveUrl(cve)} target="_blank" rel="noopener noreferrer">
                  {cve}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
