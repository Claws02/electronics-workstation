import { useMemo, useState } from "react";
import { Check, Database, Flame, Lightbulb, SkipForward, Sparkles, Trophy, X } from "lucide-react";
import { partsDb } from "../../data/partsDb";
import { GROUP_LABEL, buildQuiz, quizFor, completeCard, currentStreak, deckOrder, level, type PartRow } from "../../domain/partsdb";
import { Notice, PageHeader } from "../components/common";
import { OfferList, SpecList, StatusTag, originLabel } from "../components/PartBits";
import type { Route } from "../route";
import { localDay, useLearnProgress } from "../state/useLearnProgress";

export default function LearnPage({ navigate }: { navigate: (r: Route) => void }) {
  const { progress, save, error } = useLearnProgress();
  const today = localDay();
  // The deck is fixed when the page opens, so finishing a card doesn't reshuffle what's next.
  const [deck] = useState(() => deckOrder(partsDb.rows, progress));
  const [index, setIndex] = useState(0);
  const card = deck[index % Math.max(1, deck.length)] as PartRow | undefined;
  const learnedCount = partsDb.rows.filter((r) => progress.learned[r.id]).length;
  const streak = currentStreak(progress, today);
  const lv = level(progress.xp);

  const next = () => setIndex((i) => i + 1);

  return (
    <section className="page-section">
      <PageHeader eyebrow="LEARN" title={<>One part at a <em>time</em></>}
        intro="Read the card, take the 3-question quiz, then say what you'd build with it. A card a day keeps the streak going." />

      {error && <div className="banner banner-error" role="alert"><span>{error}</span></div>}

      <div className="learn-stats" aria-label="Your progress">
        <div><Flame size={18} /><strong>{streak}</strong><span>day streak</span></div>
        <div><Trophy size={18} /><strong>{progress.best}</strong><span>best streak</span></div>
        <div className="learn-level">
          <Sparkles size={18} /><strong>Level {lv.level}</strong><span>{progress.xp} XP</span>
          <div className="learn-bar" role="progressbar" aria-label="XP to next level" aria-valuemin={0} aria-valuemax={lv.need} aria-valuenow={lv.into}><i style={{ width: `${(lv.into / lv.need) * 100}%` }} /></div>
        </div>
        <div><Check size={18} /><strong>{learnedCount}/{partsDb.rows.length}</strong><span>parts learned</span></div>
      </div>

      {card ? (
        <LearnCard key={`${card.id}-${index}`} row={card} today={today} reviewing={!!progress.learned[card.id]} savedIdea={progress.ideas[card.id]}
          onFinish={(correct, idea) => { save(completeCard(progress, card.id, correct, today, idea)); next(); }}
          onSkip={next} />
      ) : (
        <div className="empty-card"><h3>No parts to learn yet</h3><p>The weekly watch adds new parts here.</p></div>
      )}

      <button className="text-button learn-db-link" onClick={() => navigate({ page: "db" })}><Database size={14} /> Browse the whole parts database</button>
      <Notice>Quiz answers come straight from each part's own specs. The build ideas are suggestions, not tested designs. Progress is kept on this device only and isn't in the backup file yet.</Notice>
    </section>
  );
}

function LearnCard({ row, today, reviewing, savedIdea, onFinish, onSkip }: {
  row: PartRow; today: string; reviewing: boolean; savedIdea?: string;
  onFinish: (correct: number, idea?: string) => void; onSkip: () => void;
}) {
  const quiz = useMemo(() => buildQuiz(quizFor(row, partsDb.rows), `${row.id}#${today}`), [row, today]);
  const [picks, setPicks] = useState<Array<number | undefined>>(() => quiz.map(() => undefined));
  const [idea, setIdea] = useState(savedIdea ?? "");
  const [showIdeas, setShowIdeas] = useState(false);
  const answered = picks.filter((p) => p !== undefined).length;
  const correct = picks.filter((p, i) => p !== undefined && p === quiz[i].answerIndex).length;
  const quizDone = answered === quiz.length;

  return (
    <article className="learn-card">
      <header>
        <div>
          <div className="eyebrow">{reviewing ? "REVIEW" : originLabel(row).toUpperCase()} · {GROUP_LABEL[row.grp].toUpperCase()}</div>
          <h2>{row.mpn}</h2>
          <p>{row.mfr}</p>
        </div>
        <StatusTag row={row} />
      </header>
      <p className="learn-what">{row.what}</p>
      <SpecList row={row} />
      <details className="pdb-more">
        <summary>Cost and lead time</summary>
        <OfferList row={row} today={today} />
      </details>

      {quiz.length > 0 && (
        <div className="learn-quiz">
          <h3>Quick quiz <small>{answered}/{quiz.length}</small></h3>
          {quiz.map((q, qi) => (
            <fieldset key={qi}>
              <legend>{q.question}</legend>
              {q.options.map((opt, oi) => {
                const picked = picks[qi];
                const state = picked === undefined ? "" : oi === q.answerIndex ? " right" : oi === picked ? " wrong" : " dim";
                return (
                  <button key={oi} className={`quiz-option${state}`} disabled={picked !== undefined}
                    aria-pressed={picked === oi}
                    onClick={() => setPicks((p) => p.map((v, i) => (i === qi ? oi : v)))}>
                    {picked !== undefined && oi === q.answerIndex && <Check size={14} />}
                    {picked === oi && oi !== q.answerIndex && <X size={14} />}
                    {opt}
                  </button>
                );
              })}
            </fieldset>
          ))}
          {quizDone && <p className="learn-score">{correct} of {quiz.length} right{correct === quiz.length ? ". Nice." : ". The right answers are marked."}</p>}
        </div>
      )}

      <div className="learn-challenge">
        <label className="field-label" htmlFor={`idea-${row.id}`}><Lightbulb size={14} /> What would you build with it?</label>
        <textarea id={`idea-${row.id}`} className="usecase-input" rows={2} placeholder="One line is plenty" value={idea} onChange={(e) => setIdea(e.target.value)} />
        <button className="text-button" aria-expanded={showIdeas} onClick={() => setShowIdeas((s) => !s)}>{showIdeas ? "Hide" : "Show"} some ideas</button>
        {showIdeas && <ul className="plain-list">{row.use.map((u, i) => <li key={i}>{u}</li>)}</ul>}
      </div>

      <div className="card-actions">
        <button className="primary-button" disabled={!quizDone} onClick={() => onFinish(correct, idea)}><Check size={15} /> {quizDone ? "Finish card" : "Answer the quiz to finish"}</button>
        <button className="text-button" onClick={onSkip}><SkipForward size={14} /> Skip for now</button>
      </div>
    </article>
  );
}
