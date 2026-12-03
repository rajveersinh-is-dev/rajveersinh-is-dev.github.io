import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  subscribeFrame,
  scheduleOnce,
  subscribeScroll,
  getSchedulerStats,
} from '../utils/rafScheduler';

describe('Shared rAF Scheduler (src/utils/rafScheduler.ts)', () => {
  let rafQueue: Array<(t: number) => void> = [];
  let nextId = 1;

  beforeEach(() => {
    rafQueue = [];
    nextId = 1;
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafQueue.push(cb);
      return nextId++;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {
      rafQueue = [];
    });
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => false,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const flushFrame = (now = 16) => {
    const batch = rafQueue.slice();
    rafQueue = [];
    batch.forEach((cb) => cb(now));
  };

  it('runs a single shared rAF loop across multiple active subscribers and stops on unsubscribe', () => {
    const cb1 = vi.fn();
    const cb2 = vi.fn();

    const h1 = subscribeFrame('sub-1', cb1);
    const h2 = subscribeFrame('sub-2', cb2);

    // Only one rAF request should be queued for both subscribers
    expect(window.requestAnimationFrame).toHaveBeenCalledTimes(1);
    expect(getSchedulerStats().subscriberCount).toBe(2);
    expect(getSchedulerStats().activeCount).toBe(2);

    flushFrame(16);
    expect(cb1).toHaveBeenCalledTimes(1);
    expect(cb2).toHaveBeenCalledTimes(1);

    h1.unsubscribe();
    h2.unsubscribe();
    expect(getSchedulerStats().subscriberCount).toBe(0);
    expect(getSchedulerStats().isRunning).toBe(false);
  });

  it('auto-pauses subscriber when callback returns false and resumes on wake()', () => {
    let settle = true;
    const cb = vi.fn(() => !settle);

    const handle = subscribeFrame('on-demand', cb);
    flushFrame(16);
    expect(cb).toHaveBeenCalledTimes(1);
    expect(getSchedulerStats().activeCount).toBe(0);
    expect(getSchedulerStats().isRunning).toBe(false);

    settle = false;
    handle.wake();
    expect(getSchedulerStats().activeCount).toBe(1);
    expect(getSchedulerStats().isRunning).toBe(true);

    flushFrame(32);
    expect(cb).toHaveBeenCalledTimes(2);
    handle.unsubscribe();
  });

  it('pauses when document.hidden becomes true and resumes when visible again', () => {
    let hidden = false;
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => hidden,
    });

    const cb = vi.fn();
    const handle = subscribeFrame('visibility-test', cb);
    expect(getSchedulerStats().isRunning).toBe(true);

    hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    expect(getSchedulerStats().isRunning).toBe(false);

    hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    expect(getSchedulerStats().isRunning).toBe(true);

    handle.unsubscribe();
  });

  it('coalesces scheduleOnce and passive scroll subscribers into one frame', () => {
    const onceCb = vi.fn();
    const scrollCb = vi.fn();

    const cancelOnce = scheduleOnce(onceCb);
    const unsubScroll = subscribeScroll(scrollCb);

    window.dispatchEvent(new Event('scroll'));
    window.dispatchEvent(new Event('scroll'));
    flushFrame(16);

    expect(onceCb).toHaveBeenCalledTimes(1);
    expect(scrollCb).toHaveBeenCalledTimes(1);

    cancelOnce();
    unsubScroll();
  });
});
