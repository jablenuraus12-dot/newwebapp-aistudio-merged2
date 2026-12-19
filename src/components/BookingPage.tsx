import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { FORM_ENDPOINT, getDhakaTodayISO, SITE } from '../config';
import { BUILDS } from '../data';
import { DustHeadline } from './DustHeadline';
import { NeuroIcon } from './neurons';

interface BookingPageProps {
  initialTopic: string;
  onNavigate: (hash: string) => void;
}

interface BookingFormState {
  topic: string;
  goal: string;
  timeline: string;
  date: string;
  slot: string;
  budget: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  notes: string;
  consent: boolean;
}

interface SubmittedRecord extends BookingFormState {
  referenceId: string;
  subject: string;
  submittedAt: string;
  deliveryMode: 'endpoint' | 'local';
  endpointNote?: string;
}

const TIME_SLOTS = [
  '10:30 AM BST',
  '12:00 PM BST',
  '03:00 PM BST',
  '05:00 PM BST',
  '07:30 PM BST',
  '09:00 PM BST',
];

const TIMELINES = [
  'As soon as possible',
  'Within 1 month',
  '1 – 3 months',
  'Exploring options',
];

const BUDGETS = [
  'Not sure yet',
  'Under $1,000 / BDT 1.2L',
  '$1,000 – $3,000',
  '$3,000 – $7,500',
  '$7,500+',
];

const STEPS = [
  { num: 1, label: 'Scope' },
  { num: 2, label: 'Schedule' },
  { num: 3, label: 'Details' },
];

function generateReferenceId(): string {
  const datePart = getDhakaTodayISO().replace(/-/g, '').slice(2);
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `D4S-${datePart}-${rand}`;
}

function saveRequestLocally(record: SubmittedRecord) {
  try {
    const existingRaw = window.localStorage.getItem(SITE.storageKey);
    const existing = existingRaw ? (JSON.parse(existingRaw) as SubmittedRecord[]) : [];
    const next = [record, ...existing].slice(0, 20);
    window.localStorage.setItem(SITE.storageKey, JSON.stringify(next));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function BookingPage({ initialTopic, onNavigate }: BookingPageProps) {
  const dhakaToday = getDhakaTodayISO();
  const [step, setStep] = useState<number>(1);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string>('');
  const [errors, setErrors] = useState<Partial<Record<keyof BookingFormState, string>>>({});
  const [submitted, setSubmitted] = useState<SubmittedRecord | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  const [form, setForm] = useState<BookingFormState>({
    topic: initialTopic || BUILDS[0].name,
    goal: 'Automate manual work',
    timeline: TIMELINES[1],
    date: dhakaToday,
    slot: TIME_SLOTS[1],
    budget: BUDGETS[0],
    name: '',
    email: '',
    phone: '',
    company: '',
    notes: '',
    consent: false,
  });

  useEffect(() => {
    if (initialTopic) {
      setForm((prev) => ({ ...prev, topic: initialTopic }));
    }
  }, [initialTopic]);

  const topicOptions = Array.from(
    new Set([
      ...(initialTopic ? [initialTopic] : []),
      ...BUILDS.map((b) => b.name),
      'General Consultation',
    ]),
  );

  const updateField = <K extends keyof BookingFormState>(key: K, value: BookingFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
    setSubmitError('');
  };

  const validateStep = (targetStep: number): boolean => {
    const nextErrors: Partial<Record<keyof BookingFormState, string>> = {};
    const todayDhaka = getDhakaTodayISO();

    if (targetStep === 1) {
      if (!form.topic.trim()) nextErrors.topic = 'Please select what you want to build.';
      if (!form.goal.trim()) nextErrors.goal = 'Please share your primary goal.';
    }

    if (targetStep === 2) {
      if (!form.date) {
        nextErrors.date = 'Choose a preferred date.';
      } else if (form.date < todayDhaka) {
        nextErrors.date = `Please pick ${todayDhaka} (Dhaka date) or later.`;
      }
      if (!form.slot) nextErrors.slot = 'Select a preferred Dhaka time slot.';
    }

    if (targetStep === 3) {
      if (form.name.trim().length < 2) nextErrors.name = 'Enter your full name.';
      const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim());
      if (!emailOk) nextErrors.email = 'Enter a valid email address.';
      if (form.phone.trim().length < 7) nextErrors.phone = 'Enter a reachable phone or WhatsApp number.';
      if (!form.consent) nextErrors.consent = 'Please confirm permission to contact you about this request.';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleNext = () => {
    if (validateStep(step)) {
      setStep((prev) => Math.min(3, prev + 1));
    }
  };

  const handleStepClick = (target: number) => {
    if (target <= step) {
      setStep(target);
      return;
    }
    if (validateStep(step)) {
      setStep(target);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validateStep(1) || !validateStep(2) || !validateStep(3)) {
      if (!validateStep(1)) setStep(1);
      else if (!validateStep(2)) setStep(2);
      else setStep(3);
      return;
    }

    setSubmitting(true);
    setSubmitError('');

    const referenceId = generateReferenceId();
    const subject = `D4S Consultation [${referenceId}] — ${form.topic}`;
    const payload = {
      referenceId,
      subject,
      topic: form.topic.trim(),
      goal: form.goal.trim(),
      timeline: form.timeline,
      preferredDateDhaka: form.date,
      preferredSlot: form.slot,
      budget: form.budget,
      name: form.name.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      company: form.company.trim(),
      notes: form.notes.trim(),
      consent: form.consent,
      submittedAt: new Date().toISOString(),
    };

    let deliveryMode: 'endpoint' | 'local' = 'local';
    let endpointNote: string | undefined;

    if (FORM_ENDPOINT) {
      try {
        const res = await fetch(FORM_ENDPOINT, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          deliveryMode = 'endpoint';
        } else {
          deliveryMode = 'local';
          endpointNote = `Endpoint returned ${res.status}. Your request is safely saved in this browser so you can copy or download it.`;
        }
      } catch {
        deliveryMode = 'local';
        endpointNote = 'Could not reach the configured form endpoint right now. Your request is safely saved in this browser.';
      }
    }

    const record: SubmittedRecord = {
      ...form,
      name: form.name.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      company: form.company.trim(),
      notes: form.notes.trim(),
      referenceId,
      subject,
      submittedAt: payload.submittedAt,
      deliveryMode,
      endpointNote,
    };

    saveRequestLocally(record);
    setSubmitted(record);
    setSubmitting(false);
  };

  const buildSummaryText = (rec: SubmittedRecord) =>
    [
      rec.subject,
      `Reference ID: ${rec.referenceId}`,
      `Topic: ${rec.topic}`,
      `Goal: ${rec.goal}`,
      `Timeline: ${rec.timeline}`,
      `Preferred Date (Dhaka): ${rec.date}`,
      `Preferred Time: ${rec.slot}`,
      `Budget Range: ${rec.budget}`,
      `Name: ${rec.name}`,
      `Email: ${rec.email}`,
      `Phone / WhatsApp: ${rec.phone}`,
      rec.company ? `Business: ${rec.company}` : '',
      rec.notes ? `Notes: ${rec.notes}` : '',
      `Submitted: ${rec.submittedAt}`,
    ]
      .filter(Boolean)
      .join('\n');

  const handleCopy = async () => {
    if (!submitted) return;
    const text = buildSummaryText(submitted);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    }
  };

  const handleDownload = () => {
    if (!submitted) return;
    const content = JSON.stringify(submitted, null, 2);
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${submitted.referenceId.toLowerCase()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const resetForm = () => {
    setSubmitted(null);
    setStep(1);
    setErrors({});
    setSubmitError('');
    setCopied(false);
    setForm((prev) => ({
      ...prev,
      notes: '',
      consent: false,
      date: getDhakaTodayISO(),
    }));
  };

  return (
    <section className="page-hero">
      <div className="container">
        <p className="eyebrow">
          <NeuroIcon variant="synapse" size={15} />
          Free 30-Minute Session
        </p>
        <DustHeadline text="Book your 30 min consultation" />
        <p className="page-lead" style={{ marginBottom: 32 }}>
          Tell us what slows your team down or what you want to build. We will come prepared with practical options, realistic timelines, and clear next steps.
        </p>

        {submitted ? (
          <div className="glass-panel" style={{ maxWidth: 680 }}>
            <p className="eyebrow">
              <NeuroIcon variant="single-node" size={15} />
              {submitted.deliveryMode === 'endpoint' ? 'Request Sent' : 'Saved Locally'}
            </p>
            <h2 className="section-title" style={{ marginBottom: 6 }}>
              We have your consultation brief
            </h2>
            <p className="section-subtitle" style={{ marginBottom: 14 }}>
              {submitted.deliveryMode === 'endpoint'
                ? 'Your inquiry was sent to the D4S form endpoint and a copy was saved in your browser.'
                : submitted.endpointNote ||
                  'No external form endpoint is configured yet, so your request is safely saved in this browser. Copy or download it below to share anytime.'}
            </p>

            <div className="success-ref">Ref: {submitted.referenceId}</div>

            <div>
              <div className="summary-row">
                <span className="summary-label">Subject</span>
                <span className="summary-value">{submitted.subject}</span>
              </div>
              <div className="summary-row">
                <span className="summary-label">Topic</span>
                <span className="summary-value">{submitted.topic}</span>
              </div>
              <div className="summary-row">
                <span className="summary-label">Preferred slot</span>
                <span className="summary-value">
                  {submitted.date} · {submitted.slot}
                </span>
              </div>
              <div className="summary-row">
                <span className="summary-label">Contact</span>
                <span className="summary-value">
                  {submitted.name} ({submitted.email})
                </span>
              </div>
            </div>

            <div className="success-actions">
              <button type="button" className="btn-primary" onClick={handleCopy}>
                {copied ? 'Copied summary' : 'Copy summary'}
              </button>
              <button type="button" className="btn-secondary" onClick={handleDownload}>
                Download JSON
              </button>
              <button type="button" className="btn-secondary" onClick={resetForm}>
                Book another
              </button>
              <button type="button" className="btn-secondary" onClick={() => onNavigate('#/')}>
                Back home
              </button>
            </div>
          </div>
        ) : (
          <div className="booking-layout">
            <form className="glass-panel" onSubmit={handleSubmit} noValidate>
              <div className="step-indicator" role="tablist" aria-label="Booking steps">
                {STEPS.map((s) => {
                  const active = step === s.num;
                  const done = step > s.num;
                  return (
                    <button
                      key={s.num}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      className={`step-pill${active ? ' is-active' : ''}${done ? ' is-done' : ''}`}
                      onClick={() => handleStepClick(s.num)}
                    >
                      <span className="step-num">{done ? '✓' : s.num}</span>
                      <span>{s.label}</span>
                    </button>
                  );
                })}
              </div>

              {submitError ? <div className="form-banner-error">{submitError}</div> : null}

              <div key={step} className="booking-step-panel">
                {step === 1 && (
                  <div>
                    <div className="field">
                      <label className="field-label" htmlFor="bk-topic">
                        What would you like to discuss?
                      </label>
                      <select
                        id="bk-topic"
                        className="field-select"
                        value={form.topic}
                        onChange={(e) => updateField('topic', e.target.value)}
                      >
                        {topicOptions.map((topic) => (
                          <option key={topic} value={topic}>
                            {topic}
                          </option>
                        ))}
                      </select>
                      {errors.topic ? <span className="field-error">{errors.topic}</span> : null}
                    </div>

                    <div className="field">
                      <label className="field-label" htmlFor="bk-goal">
                        Primary goal
                      </label>
                      <input
                        id="bk-goal"
                        type="text"
                        className="field-input"
                        value={form.goal}
                        onChange={(e) => updateField('goal', e.target.value)}
                        placeholder="e.g. Automate monthly invoice follow-ups"
                      />
                      {errors.goal ? <span className="field-error">{errors.goal}</span> : null}
                    </div>

                    <div className="field">
                      <label className="field-label" htmlFor="bk-timeline">
                        Target timeline
                      </label>
                      <select
                        id="bk-timeline"
                        className="field-select"
                        value={form.timeline}
                        onChange={(e) => updateField('timeline', e.target.value)}
                      >
                        {TIMELINES.map((tl) => (
                          <option key={tl} value={tl}>
                            {tl}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                {step === 2 && (
                  <div>
                    <div className="form-grid">
                      <div className="field">
                        <label className="field-label" htmlFor="bk-date">
                          Preferred date (Dhaka time)
                        </label>
                        <input
                          id="bk-date"
                          type="date"
                          className="field-input"
                          min={dhakaToday}
                          value={form.date}
                          onChange={(e) => updateField('date', e.target.value)}
                        />
                        {errors.date ? <span className="field-error">{errors.date}</span> : null}
                      </div>

                      <div className="field">
                        <label className="field-label" htmlFor="bk-budget">
                          Estimated budget range
                        </label>
                        <select
                          id="bk-budget"
                          className="field-select"
                          value={form.budget}
                          onChange={(e) => updateField('budget', e.target.value)}
                        >
                          {BUDGETS.map((b) => (
                            <option key={b} value={b}>
                              {b}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="field">
                      <span className="field-label">Preferred Dhaka time slot (BST)</span>
                      <div className="slot-grid">
                        {TIME_SLOTS.map((slot) => (
                          <button
                            key={slot}
                            type="button"
                            className={`slot-btn${form.slot === slot ? ' is-active' : ''}`}
                            onClick={() => updateField('slot', slot)}
                          >
                            {slot}
                          </button>
                        ))}
                      </div>
                      {errors.slot ? <span className="field-error">{errors.slot}</span> : null}
                    </div>
                  </div>
                )}

                {step === 3 && (
                  <div>
                    <div className="form-grid">
                      <div className="field">
                        <label className="field-label" htmlFor="bk-name">
                          Full name
                        </label>
                        <input
                          id="bk-name"
                          type="text"
                          className="field-input"
                          value={form.name}
                          onChange={(e) => updateField('name', e.target.value)}
                          placeholder="Your name"
                        />
                        {errors.name ? <span className="field-error">{errors.name}</span> : null}
                      </div>

                      <div className="field">
                        <label className="field-label" htmlFor="bk-email">
                          Email address
                        </label>
                        <input
                          id="bk-email"
                          type="email"
                          className="field-input"
                          value={form.email}
                          onChange={(e) => updateField('email', e.target.value)}
                          placeholder="you@company.com"
                        />
                        {errors.email ? <span className="field-error">{errors.email}</span> : null}
                      </div>
                    </div>

                    <div className="form-grid">
                      <div className="field">
                        <label className="field-label" htmlFor="bk-phone">
                          Phone / WhatsApp
                        </label>
                        <input
                          id="bk-phone"
                          type="tel"
                          className="field-input"
                          value={form.phone}
                          onChange={(e) => updateField('phone', e.target.value)}
                          placeholder="+880 1XXX-XXXXXX"
                        />
                        {errors.phone ? <span className="field-error">{errors.phone}</span> : null}
                      </div>

                      <div className="field">
                        <label className="field-label" htmlFor="bk-company">
                          Business / Organization (optional)
                        </label>
                        <input
                          id="bk-company"
                          type="text"
                          className="field-input"
                          value={form.company}
                          onChange={(e) => updateField('company', e.target.value)}
                          placeholder="Company name"
                        />
                      </div>
                    </div>

                    <div className="field">
                      <label className="field-label" htmlFor="bk-notes">
                        Brief notes (optional)
                      </label>
                      <textarea
                        id="bk-notes"
                        className="field-textarea"
                        value={form.notes}
                        onChange={(e) => updateField('notes', e.target.value)}
                        placeholder="Current workflow, team size, or links we should review beforehand."
                      />
                    </div>

                    <label className="consent-row">
                      <input
                        type="checkbox"
                        checked={form.consent}
                        onChange={(e) => updateField('consent', e.target.checked)}
                      />
                      <span>
                        I agree that Design For Solution (D4S Platform) may contact me regarding this consultation request.
                      </span>
                    </label>
                    {errors.consent ? <span className="field-error">{errors.consent}</span> : null}
                  </div>
                )}
              </div>

              <div className="form-actions">
                {step > 1 ? (
                  <button type="button" className="btn-secondary" onClick={() => setStep(step - 1)}>
                    Back
                  </button>
                ) : (
                  <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                    Step {step} of 3
                  </span>
                )}

                {step < 3 ? (
                  <button type="button" className="btn-primary" onClick={handleNext}>
                    Continue
                  </button>
                ) : (
                  <button type="submit" className="btn-primary" disabled={submitting}>
                    {submitting ? 'Submitting…' : 'Confirm Consultation Request'}
                  </button>
                )}
              </div>
            </form>

            <aside className="glass-panel" aria-label="Live booking summary">
              <h2 className="detail-section-title">Live summary</h2>
              <div className="summary-row">
                <span className="summary-label">Session</span>
                <span className="summary-value">30 min Free Call</span>
              </div>
              <div className="summary-row">
                <span className="summary-label">Topic</span>
                <span className="summary-value">{form.topic || '—'}</span>
              </div>
              <div className="summary-row">
                <span className="summary-label">Goal</span>
                <span className="summary-value">{form.goal || '—'}</span>
              </div>
              <div className="summary-row">
                <span className="summary-label">Timeline</span>
                <span className="summary-value">{form.timeline}</span>
              </div>
              <div className="summary-row">
                <span className="summary-label">Date (Dhaka)</span>
                <span className="summary-value">{form.date || '—'}</span>
              </div>
              <div className="summary-row">
                <span className="summary-label">Time slot</span>
                <span className="summary-value">{form.slot || '—'}</span>
              </div>
              <div className="summary-row">
                <span className="summary-label">Budget</span>
                <span className="summary-value">{form.budget}</span>
              </div>
              {form.name && (
                <div className="summary-row">
                  <span className="summary-label">Name</span>
                  <span className="summary-value">{form.name}</span>
                </div>
              )}
              <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 16, marginBottom: 0 }}>
                {FORM_ENDPOINT
                  ? 'Connected to the configured form endpoint with automatic browser backup.'
                  : 'Saves locally in your browser with instant copy and JSON download on submit.'}
              </p>
            </aside>
          </div>
        )}
      </div>
    </section>
  );
}
