// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Toaster, useToast, type ToastMessage } from "./toaster";

// The clock also runs along with real time (user-event waits on timers), so
// checks stay a little away from the exact 5 seconds.
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => {
  vi.useRealTimers();
});

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

const done: ToastMessage = { type: "success", title: "已完成" };

function ShowButton({ message }: { message: ToastMessage }) {
  const toast = useToast();
  return <button onClick={() => toast(message)}>顯示</button>;
}

async function show(message: ToastMessage) {
  render(
    <Toaster>
      <ShowButton message={message} />
    </Toaster>,
  );
  await userEvent.click(screen.getByRole("button", { name: "顯示" }));
}

const toasts = () => screen.queryAllByRole("listitem");

describe("Toaster", () => {
  it("goes away after 5 seconds", async () => {
    await show(done);

    await pass(4_500);
    expect(toasts()).toHaveLength(1);
    await pass(700);
    expect(toasts()).toHaveLength(0);
  });

  it("pauses under the pointer and goes on with the time that was left", async () => {
    await show(done);
    await pass(3_000);

    await userEvent.hover(toasts()[0]!);
    await pass(20_000);
    expect(toasts()).toHaveLength(1);

    await userEvent.unhover(toasts()[0]!);
    await pass(1_500);
    expect(toasts()).toHaveLength(1);
    await pass(700);
    expect(toasts()).toHaveLength(0);
  });

  it("pauses while the focus is on it", async () => {
    await show({ ...done, action: { label: "復原", onClick: () => {} } });
    await pass(3_000);

    act(() => screen.getByRole("button", { name: "復原" }).focus());
    await pass(20_000);
    expect(toasts()).toHaveLength(1);

    act(() => screen.getByRole("button", { name: "顯示" }).focus());
    await pass(2_200);
    expect(toasts()).toHaveLength(0);
  });

  it("F8 moves the focus to the toasts", async () => {
    await show(done);

    // user-event's keyboard has no F8.
    fireEvent.keyDown(document.body, { code: "F8" });

    expect(screen.getByRole("region", { name: "通知（F8）" })).toContainElement(
      document.activeElement as HTMLElement,
    );
  });

  it("keeps an error until it is closed", async () => {
    await show({ type: "error", title: "無法完成", description: "連線失敗" });
    await pass(60_000);
    expect(toasts()[0]).toHaveTextContent("連線失敗");

    await userEvent.click(screen.getByRole("button", { name: "關閉通知" }));
    expect(toasts()).toHaveLength(0);
  });

  it("announces the text politely", async () => {
    await show({ ...done, description: "下一次 5/1（五）" });
    await pass(100);

    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveTextContent("已完成");
    expect(status).toHaveTextContent("下一次 5/1（五）");
  });

  it("runs the action once and closes", async () => {
    const onClick = vi.fn();
    await show({ ...done, action: { label: "復原", onClick } });

    await userEvent.click(screen.getByRole("button", { name: "復原" }));

    expect(onClick).toHaveBeenCalledOnce();
    expect(toasts()).toHaveLength(0);
  });

  it("still counts down after a toast was closed under the pointer", async () => {
    await show(done);
    await userEvent.hover(toasts()[0]!);
    await userEvent.click(screen.getByRole("button", { name: "關閉通知" }));

    // Enter: a mouse click would move the pointer and end the pause.
    act(() => screen.getByRole("button", { name: "顯示" }).focus());
    await userEvent.keyboard("{Enter}");
    expect(toasts()).toHaveLength(1);
    await pass(5_200);

    expect(toasts()).toHaveLength(0);
  });
});
