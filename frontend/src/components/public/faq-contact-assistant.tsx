"use client";

import { useEffect, useState } from "react";
import { Bot, MessageCircle, Send } from "lucide-react";
import { getPublicFaqs, type FaqItem } from "@/lib/api/faqs";

const commonWords = new Set([
  "a", "an", "and", "are", "can", "do", "does", "for", "how", "i", "in", "is", "it",
  "me", "my", "of", "on", "or", "the", "to", "we", "what", "when", "where", "which",
  "who", "with", "you", "your", "ang", "at", "ba", "bakit", "dito", "din", "ito", "kailan",
  "kami", "ko", "lang", "may", "mga", "mo", "na", "namin", "ng", "niya", "nila", "nasa",
  "para", "paano", "po", "sa", "saan", "rin", "yung",
]);

function getWords(value: string): Set<string> {
  return new Set(
    value
      .toLocaleLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .match(/[\p{L}\p{N}]+/gu)
      ?.filter((word) => word.length > 1 && !commonWords.has(word)) ?? [],
  );
}

function findFaqMatches(query: string, items: FaqItem[]): FaqItem[] {
  const queryWords = getWords(query);
  if (queryWords.size === 0) return [];

  return items
    .map((item) => {
      const questionWords = getWords(item.question);
      const answerWords = getWords(item.answer);
      const questionMatches = [...queryWords].filter((word) => questionWords.has(word)).length;
      const answerMatches = [...queryWords].filter((word) => answerWords.has(word)).length;
      const matchedWords = [...queryWords].filter((word) => questionWords.has(word) || answerWords.has(word)).length;
      const score = questionMatches * 2 + answerMatches;
      return { item, score, questionMatches, answerMatches, matchedWords };
    })
    .filter(({ matchedWords }) => matchedWords >= Math.ceil(queryWords.size / 2))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ item }) => item);
}

type FaqContactAssistantProps = {
  onContactClick: (question: string) => void;
};

export function FaqContactAssistant({ onContactClick }: FaqContactAssistantProps) {
  const [items, setItems] = useState<FaqItem[]>([]);
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<FaqItem[]>([]);
  const [hasAsked, setHasAsked] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    getPublicFaqs()
      .then(setItems)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Unable to load hospital FAQs."))
      .finally(() => setIsLoading(false));
  }, []);

  function showAnswer(item: FaqItem) {
    setQuery(item.question);
    setMatches([item]);
    setHasAsked(true);
  }

  function handleAsk(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = query.trim();
    if (!question) return;
    setMatches(findFaqMatches(question, items));
    setHasAsked(true);
  }

  return (
    <section aria-labelledby="assistant-heading" className="overflow-hidden rounded-xl border border-violet-200 bg-white shadow-[0_16px_35px_rgba(76,29,149,0.05)]">
      <div className="border-b border-violet-100 bg-violet-50/80 px-5 py-4">
        <p className="text-[0.68rem] font-bold uppercase tracking-[0.24em] text-violet-700">Helpful answers</p>
        <h2 id="assistant-heading" className="mt-1 flex items-center gap-2 text-xl font-semibold text-slate-900">
          <Bot size={21} aria-hidden="true" className="text-violet-700" />
          Ask the hospital
        </h2>
        <p className="mt-1 text-sm text-slate-600">Answers come from the hospital&apos;s published FAQs.</p>
      </div>
      <div className="space-y-5 p-5 sm:p-6">
        <form onSubmit={handleAsk} className="flex flex-col gap-2 sm:flex-row">
          <label className="sr-only" htmlFor="faq-assistant-question">Ask a general question</label>
          <input
            id="faq-assistant-question"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            maxLength={500}
            placeholder="Type a general question"
            className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-500"
          />
          <button type="submit" disabled={!query.trim() || isLoading} className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-800 disabled:cursor-not-allowed disabled:bg-violet-400">
            <Send size={15} aria-hidden="true" />
            Ask
          </button>
        </form>

        <p className="text-xs leading-5 text-slate-500">
          This assistant only searches published FAQs. Don&apos;t enter medical or private information. Questions are not saved unless you choose to send an inquiry.
        </p>

        {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
        {isLoading ? <p role="status" className="text-sm text-slate-500">Loading hospital FAQs...</p> : null}

        {!isLoading && !error && !hasAsked && items.length > 0 ? (
          <div>
            <p className="mb-2 text-sm font-semibold text-slate-800">Common questions</p>
            <div className="flex flex-wrap gap-2">
              {items.slice(0, 4).map((item) => (
                <button key={item.id} type="button" onClick={() => showAnswer(item)} className="rounded-full border border-violet-200 bg-white px-3 py-2 text-left text-xs font-medium text-violet-800 transition hover:bg-violet-50">
                  {item.question}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {hasAsked ? (
          <div aria-live="polite" className="space-y-3">
            {matches.length > 0 ? matches.map((item) => (
              <article key={item.id} className="rounded-xl border border-violet-100 bg-violet-50/50 p-4">
                <h3 className="font-semibold text-slate-900">{item.question}</h3>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{item.answer}</p>
                <p className="mt-3 text-xs text-slate-500">{item.category}</p>
              </article>
            )) : (
              <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
                I couldn&apos;t find a published FAQ that answers this. You can send your question to the hospital team.
              </p>
            )}
          </div>
        ) : null}

        {items.length === 0 && !isLoading && !error ? (
          <p className="text-sm text-slate-600">There are no published FAQs yet. You can still send an inquiry to the hospital.</p>
        ) : null}

        <button type="button" onClick={() => onContactClick(query.trim())} className="inline-flex items-center gap-2 rounded-xl border border-violet-300 px-4 py-2.5 text-sm font-semibold text-violet-800 transition hover:bg-violet-50">
          <MessageCircle size={16} aria-hidden="true" />
          Send an inquiry to the hospital
        </button>
      </div>
    </section>
  );
}
