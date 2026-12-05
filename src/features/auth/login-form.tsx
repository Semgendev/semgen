"use client";

import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import { Gift, Loader2, MailCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";

import { withBasePath } from "@/lib/base-path";

import { sendMagicLink, signInWithGoogle, type MagicLinkState } from "./actions";

const initialState: MagicLinkState = { status: "idle" };

type LoginFormProps = {
  locale: string;
  next?: string;
  linkError: boolean;
};

// Google is on unless the build turns it off (a project without the Google provider set up).
const GOOGLE_ENABLED = process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED !== "false";

function GoogleButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="bg-text text-bg focus-visible:ring-focus flex h-12 w-full items-center justify-center gap-3 rounded-xl text-[15px] font-semibold shadow-lg transition-[transform,opacity] outline-none hover:opacity-90 focus-visible:ring-2 focus-visible:ring-offset-2 active:scale-[0.99] disabled:opacity-60"
    >
      {pending ? (
        <Loader2 className="size-5 animate-spin" aria-hidden="true" />
      ) : (
        // the official Google mark (Google's sign-in branding rules ask for it unchanged)
        // eslint-disable-next-line @next/next/no-img-element
        <img src={withBasePath("/brand/google-g.svg")} alt="" className="size-5" />
      )}
      {label}
    </button>
  );
}

export function LoginForm({ locale, next, linkError }: LoginFormProps) {
  const t = useTranslations("auth");
  const [state, formAction, pending] = useActionState(sendMagicLink, initialState);
  const turnstile = useRef<TurnstileInstance>(null);
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

  useEffect(() => {
    if (state.status === "error") turnstile.current?.reset();
  }, [state]);

  if (state.status === "sent") {
    return (
      <div role="status" className="glass-soft flex flex-col items-start gap-3 rounded-2xl p-5">
        <span className="bg-brand text-on-brand flex size-10 items-center justify-center rounded-xl">
          <MailCheck className="size-5" aria-hidden="true" />
        </span>
        <h2 className="text-text text-xl font-semibold">{t("sentTitle")}</h2>
        <p className="text-text-2">{t("sentBody")}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {linkError && state.status === "idle" ? (
        <p role="alert" className="text-danger text-sm">
          {t("linkError")}
        </p>
      ) : null}

      {GOOGLE_ENABLED ? (
        <>
          <form action={signInWithGoogle}>
            <input type="hidden" name="locale" value={locale} />
            {next ? <input type="hidden" name="next" value={next} /> : null}
            <GoogleButton label={t("google")} />
          </form>
          <div className="text-text-3 flex items-center gap-3 text-xs font-medium tracking-widest uppercase">
            <span className="h-px flex-1 bg-[color-mix(in_oklab,var(--text)_14%,transparent)]" />
            {t("or")}
            <span className="h-px flex-1 bg-[color-mix(in_oklab,var(--text)_14%,transparent)]" />
          </div>
        </>
      ) : null}

      <form action={formAction} className="flex flex-col gap-3">
        <input type="hidden" name="locale" value={locale} />
        {next ? <input type="hidden" name="next" value={next} /> : null}

        <label htmlFor="email" className="text-text-2 text-sm font-medium">
          {t("emailLabel")}
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder={t("emailPlaceholder")}
          required
          maxLength={254}
          className="glass-soft text-text placeholder:text-text-3 focus-visible:ring-focus h-12 rounded-xl px-4 text-[15px] outline-none focus-visible:ring-2"
        />

        {siteKey ? (
          <Turnstile
            ref={turnstile}
            siteKey={siteKey}
            options={{ language: locale, theme: "dark" }}
          />
        ) : null}

        {state.status === "error" ? (
          <p role="alert" className="text-danger text-sm">
            {t(`errors.${state.code}`)}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={pending}
          className="bg-brand text-on-brand focus-visible:ring-focus flex h-12 items-center justify-center gap-2 rounded-xl text-[15px] font-semibold transition-[transform,opacity] outline-none hover:opacity-90 focus-visible:ring-2 focus-visible:ring-offset-2 active:scale-[0.99] disabled:opacity-60"
        >
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
          {pending ? t("sending") : t("submit")}
        </button>
      </form>

      <p className="text-text-2 flex items-center gap-2 text-sm">
        <span className="bg-spark text-on-spark flex size-6 shrink-0 items-center justify-center rounded-lg">
          <Gift className="size-3.5" aria-hidden="true" />
        </span>
        {t("bonus")}
      </p>
    </div>
  );
}
