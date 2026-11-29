"use client";

import { useActionState, useState } from "react";
import { bookAction, type BookState } from "./actions";
import { addDays, dayString, parseDay, todayIn } from "@/lib/common";
import { EXTRAS, FREQUENCIES, MAX_DAYS_AHEAD, MIN_DAYS_AHEAD, SERVICES, canRepeat, checkQuoteInput, isSaturday, quote, servedPostcode, type Extra, type Frequency, type Service } from "@/lib/rules";

type Dict = Record<string, string>;
type Labels = { svc: Record<string, unknown>; bk: Dict; q: Dict };

export function BookForm({ lang, labels, errors }: { lang: string; labels: Labels; errors: Record<string, string> }) {
  const [state, action, pending] = useActionState<BookState, FormData>(bookAction.bind(null, lang), null);
  const [service, setService] = useState<Service>("STANDARD");
  const [area, setArea] = useState("90");
  const [bathrooms, setBathrooms] = useState("1");
  const [extras, setExtras] = useState<Extra[]>([]);
  const [frequency, setFrequency] = useState<Frequency>("ONCE");
  const [date, setDate] = useState("");
  const [postcode, setPostcode] = useState("");
  const { bk, q } = labels;
  const svc = labels.svc as { extra: Dict; freq: Dict } & Record<string, { name: string }>;
  const msg = state?.error ? (errors[state.error] ?? errors.generic) : null;

  const repeat = canRepeat(service);
  const freq = repeat ? frequency : "ONCE";
  const day = parseDay(date);
  const input = { service, area: Number(area), bathrooms: Number(bathrooms), extras, frequency: freq, saturday: day ? isSaturday(day) : false };
  const valid = area !== "" && checkQuoteInput(input) === null;
  const result = valid ? quote(input) : null;
  const today = todayIn(new Date());
  const money = (c: number) => new Intl.NumberFormat(`${lang}-BE`, { style: "currency", currency: "EUR" }).format(c / 100);
  const outOfArea = postcode.length === 4 && !servedPostcode(postcode);

  return (
    <form action={action} className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
      <div className="grid gap-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className="label" htmlFor="service">{bk.service}</label>
            <select id="service" name="service" className="field" value={service} onChange={(e) => setService(e.target.value as Service)} data-testid="service-select">
              {SERVICES.map((s) => <option key={s} value={s}>{svc[s].name}</option>)}
            </select></div>
          <div><label className="label" htmlFor="frequency">{bk.frequency}</label>
            <select id="frequency" name="frequency" className="field" value={freq} disabled={!repeat} onChange={(e) => setFrequency(e.target.value as Frequency)} aria-describedby="freq-note" data-testid="frequency-select">
              {FREQUENCIES.map((f) => <option key={f} value={f}>{svc.freq[f]}</option>)}
            </select>
            {!repeat && <input type="hidden" name="frequency" value="ONCE" />}
            <p id="freq-note" className="mt-1 text-xs text-muted">{bk.frequencyNote}</p></div>
          <div><label className="label" htmlFor="area">{bk.area}</label><input id="area" name="area" type="number" min={10} max={2000} step={1} inputMode="numeric" className="field" required value={area} onChange={(e) => setArea(e.target.value)} data-testid="area" /></div>
          <div><label className="label" htmlFor="bathrooms">{bk.bathrooms}</label><input id="bathrooms" name="bathrooms" type="number" min={0} max={10} step={1} inputMode="numeric" className="field" required value={bathrooms} onChange={(e) => setBathrooms(e.target.value)} data-testid="bathrooms" /></div>
        </div>
        <fieldset><legend className="label">{bk.extras}</legend>
          <div className="flex flex-wrap gap-3">
            {EXTRAS.map((e) => (
              <label key={e} className="pill cursor-pointer">
                <input type="checkbox" name="extras" value={e} checked={extras.includes(e)} onChange={(ev) => setExtras(ev.target.checked ? [...extras, e] : extras.filter((x) => x !== e))} data-testid={`extra-${e}`} /> {svc.extra[e]}
              </label>
            ))}
          </div>
        </fieldset>
        <div><label className="label" htmlFor="date">{bk.date}</label>
          <input id="date" name="date" type="date" className="field max-w-xs" required min={dayString(addDays(today, MIN_DAYS_AHEAD))} max={dayString(addDays(today, MAX_DAYS_AHEAD))} value={date} onChange={(e) => setDate(e.target.value)} aria-describedby="date-note" data-testid="date" />
          <p id="date-note" className="mt-1 text-xs text-muted">{bk.dateNote}</p></div>
        <fieldset className="grid gap-4 sm:grid-cols-2"><legend className="label">{bk.address}</legend>
          <div className="sm:col-span-2"><label className="label" htmlFor="street">{bk.street}</label><input id="street" name="street" autoComplete="street-address" className="field" required minLength={3} maxLength={80} /></div>
          <div><label className="label" htmlFor="postcode">{bk.postcode}</label><input id="postcode" name="postcode" autoComplete="postal-code" inputMode="numeric" className="field" required maxLength={4} value={postcode} onChange={(e) => setPostcode(e.target.value.trim())} aria-describedby="pc-note" data-testid="postcode" />
            <p id="pc-note" className="err" data-testid="postcode-note">{outOfArea ? bk.outOfArea : ""}</p></div>
          <div><label className="label" htmlFor="city">{bk.city}</label><input id="city" name="city" autoComplete="address-level2" className="field" required minLength={2} maxLength={60} /></div>
        </fieldset>
        <fieldset className="grid gap-4 sm:grid-cols-2"><legend className="label">{bk.you}</legend>
          <div className="sm:col-span-2"><label className="label" htmlFor="name">{bk.name}</label><input id="name" name="name" autoComplete="name" className="field" required minLength={2} maxLength={80} /></div>
          <div><label className="label" htmlFor="email">{bk.email}</label><input id="email" name="email" type="email" autoComplete="email" className="field" required maxLength={120} /></div>
          <div><label className="label" htmlFor="phone">{bk.phone}</label><input id="phone" name="phone" type="tel" autoComplete="tel" className="field" required maxLength={20} /></div>
          <div className="sm:col-span-2"><label className="label" htmlFor="note">{bk.note}</label><textarea id="note" name="note" className="field" maxLength={300} /></div>
        </fieldset>
        <div className="hp" aria-hidden><label htmlFor="website">{bk.hp}</label><input id="website" name="website" tabIndex={-1} autoComplete="off" /></div>
      </div>

      <aside aria-label={q.title} className="lg:sticky lg:top-6 lg:self-start">
        <div className="sum" aria-live="polite">
          <h2 className="text-2xl">{q.title}</h2>
          {result ? (
            <dl className="mt-3 grid grid-cols-[1fr_auto] gap-x-4 gap-y-2" data-testid="quote">
              <dt>{q.hours}</dt><dd data-testid="q-hours">{q.hoursValue.replace("{n}", String(result.hours))}</dd>
              <dt>{q.subtotal}</dt><dd data-testid="q-subtotal">{money(result.subtotalCents)}</dd>
              {result.discountCents > 0 && <><dt>{q.discount}</dt><dd data-testid="q-discount">−{money(result.discountCents)}</dd></>}
              {result.surchargeCents > 0 && <><dt>{q.surcharge}</dt><dd data-testid="q-surcharge">+{money(result.surchargeCents)}</dd></>}
              <dt className="font-extrabold !text-ink">{q.total}</dt><dd className="big-num !text-3xl" data-testid="q-total">{money(result.totalCents)}</dd>
              <dt className="text-xs">{q.vat}</dt><dd className="text-xs" data-testid="q-vat">{money(result.vatCents)}</dd>
            </dl>
          ) : <p className="mt-3 text-muted" data-testid="q-invalid">{q.invalid}</p>}
        </div>
        {msg && <p className="err mt-3" role="alert" data-testid="book-error">{msg}</p>}
        <p className="mt-3 text-xs text-muted">{bk.privacy}</p>
        <button className="btn mt-3 w-full" disabled={pending || outOfArea} data-testid="book-submit">{pending ? bk.submitting : bk.submit}</button>
      </aside>
    </form>
  );
}
