"use client";

import { useState, useTransition } from "react";
import { useT } from "@/lib/i18n/client";
import Avatar from "@/components/Avatar";
import { createSubgroup } from "../../../actions";

type Member = { id: string; display_name: string };

// "Gift" tab: tap who the present is for (1), create (2). Everyone else in the
// group is copied into a new private group, and we land on its add-expense page.
export default function GiftForm({
  groupId,
  members,
  myMemberId,
}: {
  groupId: string;
  members: Member[];
  myMemberId?: string;
}) {
  const t = useT();
  const [picked, setPicked] = useState<string[]>([]);
  const [customName, setCustomName] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const others = members.filter((m) => m.id !== myMemberId);
  const recipients = others.filter((m) => picked.includes(m.id));
  const recipientNames = recipients.map((m) => m.display_name).join(", ");
  const autoName = recipients.length
    ? t("gift.defaultName", { names: recipientNames })
    : "";
  const name = customName ?? autoName;
  const remaining = others.length - recipients.length;
  const canCreate = recipients.length > 0 && remaining > 0 && !pending;

  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const create = () =>
    startTransition(async () => {
      setError(null);
      try {
        await createSubgroup(groupId, picked, name || autoName);
      } catch (e) {
        // redirect() also lands here as a special error; let it through
        if (e && typeof e === "object" && "digest" in e) throw e;
        setError(t("gift.error"));
      }
    });

  if (others.length < 2) {
    return <p className="card p-4 text-sm text-muted">{t("gift.tooFew")}</p>;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="card flex flex-col gap-3 p-4">
        <p className="font-semibold">{t("gift.whoFor")}</p>
        <div className="flex flex-wrap gap-2">
          {others.map((m) => {
            const on = picked.includes(m.id);
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => toggle(m.id)}
                aria-pressed={on}
                className={`flex items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3.5 text-sm font-semibold transition-colors ${
                  on
                    ? "bg-primary text-primary-ink"
                    : "bg-surface-2 text-ink hover:bg-line"
                }`}
              >
                <Avatar name={m.display_name} size={26} />
                {on && "🎁 "}
                {m.display_name}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-muted">{t("gift.explain")}</p>
      </div>

      {recipients.length > 0 && (
        <div className="card flex flex-col gap-2 p-4">
          <label className="text-sm font-semibold" htmlFor="gift-name">
            {t("gift.nameLabel")}
          </label>
          <input
            id="gift-name"
            value={name}
            maxLength={100}
            onChange={(e) => setCustomName(e.target.value)}
            className="rounded-xl border border-line bg-surface px-3 py-2"
          />
          <p className="text-sm text-muted">
            🔒 {t("gift.hiddenFrom", { names: recipientNames })}
          </p>
        </div>
      )}

      {error && <p className="text-sm text-neg">{error}</p>}

      <button
        type="button"
        onClick={create}
        disabled={!canCreate}
        className="rounded-xl bg-primary py-3 font-bold text-primary-ink transition-colors hover:bg-primary-hover disabled:opacity-50"
      >
        {pending
          ? t("gift.creating")
          : recipients.length
            ? t("gift.create", { count: String(remaining + 1) })
            : t("gift.pickFirst")}
      </button>
    </div>
  );
}
