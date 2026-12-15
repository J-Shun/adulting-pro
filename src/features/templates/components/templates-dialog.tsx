"use client";

import {
  useEffect,
  useId,
  useReducer,
  useRef,
  type Dispatch,
  type RefObject,
} from "react";

import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { WELCOME_SUMMARY } from "@/features/account/welcome";
import type { ReminderDto } from "@/features/reminders/types";
import { ApiClientError, errorMessage } from "@/lib/api/client";

import { SETUP_EXPLANATIONS } from "../labels";
import {
  checkedTemplateIds,
  confirmList,
  flowReducer,
  type FlowAction,
  type FlowState,
  type PackRun,
} from "../pack-flow";
import { findPack, PACKS, STARTER_PACK_ID } from "../packs";
import { TEMPLATE_CATEGORIES, type Pack, type Template } from "../schema";
import { TEMPLATES } from "../templates";
import { templateSetup, type TemplateSetup } from "../to-reminder";
import { useCreateBatch } from "../use-create-batch";
import { SetupTag } from "./setup-tag";

/**
 * Where the dialog starts: the welcome for a first sign-in, the list of
 * packs and templates, or the Starter Pack.
 */
export type TemplatesEntry = "welcome" | "choose" | "starter";

type CreateBatch = ReturnType<typeof useCreateBatch>;

/**
 * "使用模板" and the Starter Pack (UI spec 4.3): pick a pack and answer its
 * questions, or pick a single template.
 */
export function TemplatesDialog({
  open,
  session,
  entry,
  onClose,
  onCreated,
  onPickTemplate,
  onReturnFocus,
}: {
  open: boolean;
  /** Changes every time the dialog is opened, to start from the beginning. */
  session: number;
  entry: TemplatesEntry;
  onClose: () => void;
  /** The batch is created: the reminders, in the order of the screen. */
  onCreated: (items: ReminderDto[]) => void;
  /** A single template is picked, to prefill the new reminder form. */
  onPickTemplate: (template: Template) => void;
  /** Called once the dialog is gone, to put the focus back on the page. */
  onReturnFocus: () => void;
}) {
  const create = useCreateBatch();

  // Closing while the batch is on its way would hide the outcome.
  const close = () => {
    if (!create.isPending) onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent
        onOpenAutoFocus={(event) => {
          // Radix picks the first control; a step can name a better one.
          const preferred =
            event.currentTarget instanceof HTMLElement &&
            event.currentTarget.querySelector<HTMLElement>("[data-autofocus]");
          if (preferred) {
            event.preventDefault();
            preferred.focus();
          }
        }}
        onCloseAutoFocus={(event) => {
          // There is no trigger button for Radix to return to: several
          // buttons on the page open this dialog.
          event.preventDefault();
          onReturnFocus();
        }}
      >
        <Steps
          key={session}
          entry={entry}
          create={create}
          onClose={close}
          onCreated={onCreated}
          onPickTemplate={onPickTemplate}
        />
      </DialogContent>
    </Dialog>
  );
}

function initialState(entry: TemplatesEntry): FlowState {
  if (entry === "welcome") return { step: "welcome" };
  const choose: FlowState = { step: "choose" };
  if (entry === "choose") return choose;

  return flowReducer(choose, startPack(starterPack()));
}

function starterPack(): Pack {
  const pack = findPack(STARTER_PACK_ID);
  if (!pack) throw new Error(`No pack "${STARTER_PACK_ID}"`);
  return pack;
}

/** A new run of the pack gets a new idempotency key. */
const startPack = (pack: Pack): FlowAction => ({
  type: "start_pack",
  pack,
  batchId: crypto.randomUUID(),
});

function Steps({
  entry,
  create,
  onClose,
  onCreated,
  onPickTemplate,
}: {
  entry: TemplatesEntry;
  create: CreateBatch;
  onClose: () => void;
  onCreated: (items: ReminderDto[]) => void;
  onPickTemplate: (template: Template) => void;
}) {
  const [state, dispatch] = useReducer(flowReducer, entry, initialState);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // On every new step, focus its heading so it is read out. Not on the
  // first one: Radix has already put the focus on its first control.
  const stepKey =
    state.step === "question" ? `question-${state.index}` : state.step;
  const shownRef = useRef(stepKey);
  useEffect(() => {
    if (shownRef.current === stepKey) return;
    shownRef.current = stepKey;
    headingRef.current?.focus();
  }, [stepKey]);

  switch (state.step) {
    case "welcome":
      return (
        <WelcomeStep
          onStart={() => dispatch(startPack(starterPack()))}
          onSkip={onClose}
        />
      );
    case "choose":
      return (
        <ChooseStep
          headingRef={headingRef}
          onStartPack={(pack) => dispatch(startPack(pack))}
          onPickTemplate={onPickTemplate}
        />
      );
    case "question":
      return (
        <QuestionStep
          run={state}
          index={state.index}
          headingRef={headingRef}
          dispatch={dispatch}
        />
      );
    case "confirm":
      return (
        <ConfirmStep
          run={state}
          headingRef={headingRef}
          dispatch={dispatch}
          create={create}
          onClose={onClose}
          onCreated={onCreated}
        />
      );
  }
}

const headingClass = "text-base font-semibold outline-none";

/** First sign-in only (UI spec 4.0). It is never shown again. */
function WelcomeStep({
  onStart,
  onSkip,
}: {
  onStart: () => void;
  onSkip: () => void;
}) {
  return (
    <>
      <DialogHeader>
        <DialogTitle>歡迎使用超越初級大人</DialogTitle>
        <DialogDescription className="text-base text-foreground">
          {WELCOME_SUMMARY.join("")}
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <Link
          href="/about"
          target="_blank"
          rel="noopener"
          className="text-primary underline underline-offset-4"
        >
          了解更多（另開分頁）
        </Link>
      </DialogBody>
      <DialogFooter>
        <Button size="lg" data-autofocus onClick={onStart}>
          用 Starter Pack 快速開始
        </Button>
        <Button size="lg" variant="ghost" onClick={onSkip}>
          先自己看看
        </Button>
      </DialogFooter>
    </>
  );
}

function ChooseStep({
  headingRef,
  onStartPack,
  onPickTemplate,
}: {
  headingRef: RefObject<HTMLHeadingElement | null>;
  onStartPack: (pack: Pack) => void;
  onPickTemplate: (template: Template) => void;
}) {
  const id = useId();

  return (
    <>
      <DialogHeader>
        <DialogTitle>使用模板</DialogTitle>
        <DialogDescription>套用一整包，或只挑一個。</DialogDescription>
      </DialogHeader>
      <DialogBody className="flex flex-col gap-6">
        <section
          aria-labelledby={`${id}-packs`}
          className="flex flex-col gap-2"
        >
          <h3
            id={`${id}-packs`}
            ref={headingRef}
            tabIndex={-1}
            className={headingClass}
          >
            模板包
          </h3>
          <ul className="flex flex-col gap-2">
            {PACKS.map((pack) => (
              <li key={pack.id}>
                <button
                  type="button"
                  onClick={() => onStartPack(pack)}
                  className="flex w-full flex-col gap-1 rounded-xl border p-4 text-left transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <span className="font-medium">{pack.name}</span>
                  <span className="text-muted-foreground">{pack.summary}</span>
                  <span className="text-xs text-muted-foreground">
                    包含 {pack.templates.length} 個模板
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section
          aria-labelledby={`${id}-single`}
          className="flex flex-col gap-2"
        >
          <h3 id={`${id}-single`} className={headingClass}>
            單一模板
          </h3>
          <p className="text-muted-foreground">
            點一個就開啟預填好的新增表單，按儲存才會建立。
          </p>
          {TEMPLATE_CATEGORIES.map((category) => {
            const templates = TEMPLATES.filter(
              (template) => template.category === category,
            );
            if (templates.length === 0) return null;
            return (
              <div key={category} className="flex flex-col gap-1 pt-2">
                <h4 className="text-xs font-medium text-muted-foreground">
                  {category}
                </h4>
                <ul className="flex flex-col">
                  {templates.map((template) => (
                    <li key={template.id}>
                      <button
                        type="button"
                        onClick={() => onPickTemplate(template)}
                        className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-2 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                      >
                        <span>{template.title}</span>
                        <SetupTag setup={templateSetup(template)} />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </section>
      </DialogBody>
    </>
  );
}

function QuestionStep({
  run,
  index,
  headingRef,
  dispatch,
}: {
  run: PackRun;
  index: number;
  headingRef: RefObject<HTMLHeadingElement | null>;
  dispatch: Dispatch<FlowAction>;
}) {
  const { questions } = run.pack;
  const question = questions[index];
  if (!question) return null;
  const answer = (value: boolean | null) => dispatch({ type: "answer", value });

  return (
    <>
      <DialogHeader>
        <DialogTitle>{run.pack.name}</DialogTitle>
        <DialogDescription>
          回答幾個問題，挑出適合你的提醒。答案不會保存。
        </DialogDescription>
      </DialogHeader>
      <DialogBody className="flex flex-col gap-4">
        <h3
          ref={headingRef}
          tabIndex={-1}
          className="flex flex-col gap-1 text-lg font-semibold outline-none"
        >
          <span className="text-sm font-normal text-muted-foreground">
            <span aria-hidden>
              {index + 1}/{questions.length}
            </span>
            <span className="sr-only">
              第 {index + 1} 題，共 {questions.length} 題
            </span>
          </span>
          {question.text}
        </h3>
        <div className="flex gap-3">
          <Button size="lg" className="flex-1" onClick={() => answer(true)}>
            是
          </Button>
          <Button
            size="lg"
            variant="outline"
            className="flex-1"
            onClick={() => answer(false)}
          >
            否
          </Button>
        </div>
      </DialogBody>
      <DialogFooter className="flex-row justify-between">
        {index > 0 ? (
          <Button variant="ghost" onClick={() => dispatch({ type: "back" })}>
            上一題
          </Button>
        ) : (
          <span />
        )}
        <Button variant="ghost" onClick={() => answer(null)}>
          跳過
        </Button>
      </DialogFooter>
    </>
  );
}

const SETUP_ORDER: TemplateSetup[] = ["ready", "needs_date", "needs_schedule"];

function ConfirmStep({
  run,
  headingRef,
  dispatch,
  create,
  onClose,
  onCreated,
}: {
  run: PackRun;
  headingRef: RefObject<HTMLHeadingElement | null>;
  dispatch: Dispatch<FlowAction>;
  create: CreateBatch;
  onClose: () => void;
  onCreated: (items: ReminderDto[]) => void;
}) {
  const id = useId();
  // Set at once, before React has disabled the button: a second click in
  // the same moment sends nothing (US-12-AC1).
  const submittingRef = useRef(false);
  const suggestions = confirmList(run);
  const ids = checkedTemplateIds(run);
  const pending = create.isPending;
  // Only this run's failure: the mutation outlives the dialog.
  const error =
    create.variables?.batchId === run.batchId && !pending ? create.error : null;
  const conflict = error instanceof ApiClientError && error.code === "conflict";

  async function submit() {
    if (submittingRef.current || ids.length === 0) return;
    submittingRef.current = true;
    try {
      // The same key on every attempt: a retry after a failure that in fact
      // went through returns that batch instead of making another.
      const { items } = await create.mutateAsync({
        batchId: run.batchId,
        templateIds: ids,
      });
      onCreated(items);
    } catch {
      // Shown below, from create.error.
    } finally {
      submittingRef.current = false;
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{run.pack.name}</DialogTitle>
        <DialogDescription>
          勾選想建立的提醒，建立後可在提醒頁逐項設定。
        </DialogDescription>
      </DialogHeader>
      <DialogBody className="flex flex-col gap-4">
        <h3 ref={headingRef} tabIndex={-1} className={headingClass}>
          確認要建立的提醒
        </h3>
        <dl className="grid grid-cols-[auto_1fr] items-start gap-x-3 gap-y-2 rounded-xl bg-muted p-3">
          {SETUP_ORDER.map((setup) => (
            <div key={setup} className="col-span-2 grid grid-cols-subgrid">
              <dt>
                <SetupTag setup={setup} />
              </dt>
              <dd className="text-muted-foreground">
                {SETUP_EXPLANATIONS[setup]}
              </dd>
            </div>
          ))}
        </dl>
        <ul className="flex flex-col gap-2">
          {suggestions.map(({ template, reason, checked }) => {
            const itemId = `${id}-${template.id}`;
            return (
              <li key={template.id}>
                <label className="flex cursor-pointer gap-3 rounded-xl border p-3 has-checked:border-primary">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={pending}
                    onChange={() =>
                      dispatch({ type: "toggle", templateId: template.id })
                    }
                    aria-labelledby={`${itemId}-title`}
                    aria-describedby={`${itemId}-tag ${itemId}-reason`}
                    className="mt-0.5 size-4 shrink-0 accent-primary"
                  />
                  <span className="flex flex-col gap-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span id={`${itemId}-title`} className="font-medium">
                        {template.title}
                      </span>
                      <SetupTag
                        id={`${itemId}-tag`}
                        setup={templateSetup(template)}
                      />
                    </span>
                    <span
                      id={`${itemId}-reason`}
                      className="text-muted-foreground"
                    >
                      {reason}
                    </span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </DialogBody>
      <DialogFooter>
        {error !== null && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/40 p-3"
          >
            <p>{errorMessage(error)}</p>
            {conflict && (
              <Button variant="outline" onClick={onClose}>
                查看提醒
              </Button>
            )}
          </div>
        )}
        <div className="flex items-center gap-3">
          {run.pack.questions.length > 0 && (
            <Button
              variant="ghost"
              disabled={pending}
              onClick={() => dispatch({ type: "back" })}
            >
              上一題
            </Button>
          )}
          <p className="ml-auto text-muted-foreground">已選 {ids.length} 項</p>
          <Button
            size="lg"
            disabled={pending || ids.length === 0}
            onClick={() => void submit()}
          >
            {pending ? "建立中…" : "確認建立"}
          </Button>
        </div>
      </DialogFooter>
    </>
  );
}
