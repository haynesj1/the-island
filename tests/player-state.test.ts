import { describe, expect, it } from 'vitest';
import { initialState, isListening, progressFraction, reduce, statusLine, timeLeftLabel, toggleLabel, type PlayerEvent } from '../src/lib/player-state';

const run = (events: PlayerEvent[]) => events.reduce(reduce, initialState);

describe('player state', () => {
  it('asks about eyes first and ignores play events before an answer', () => {
    expect(initialState.phase).toBe('choose');
    expect(reduce(initialState, { type: 'playing' })).toEqual(initialState);
    expect(reduce(initialState, { type: 'resume' })).toEqual(initialState);
  });
  it('remembers the eye choice and loads', () => {
    expect(run([{ type: 'choose-eyes', eyes: 'closed' }])).toEqual({ phase: 'loading', eyes: 'closed' });
  });
  it('plays, pauses and resumes', () => {
    const s = run([{ type: 'choose-eyes', eyes: 'open' }, { type: 'playing' }, { type: 'pause' }]);
    expect(s.phase).toBe('paused');
    expect(reduce(s, { type: 'resume' }).phase).toBe('loading');
    expect(reduce(reduce(s, { type: 'resume' }), { type: 'playing' }).phase).toBe('playing');
  });
  it('does not pause when not playing', () => {
    expect(reduce(initialState, { type: 'pause' })).toEqual(initialState);
  });
  it('ends, and can restart at the eyes question', () => {
    const s = run([{ type: 'choose-eyes', eyes: 'open' }, { type: 'playing' }, { type: 'ended' }]);
    expect(s.phase).toBe('ended');
    expect(reduce(s, { type: 'restart' })).toEqual(initialState);
  });
  it('returns to playing when audio restarts after ending (e.g. Media Session play)', () => {
    const s = run([{ type: 'choose-eyes', eyes: 'open' }, { type: 'playing' }, { type: 'ended' }, { type: 'playing' }]);
    expect(s).toEqual({ phase: 'playing', eyes: 'open' });
  });
  it('shows an error after a failure but not before anything started', () => {
    expect(reduce(initialState, { type: 'error' })).toEqual(initialState);
    expect(run([{ type: 'choose-eyes', eyes: 'open' }, { type: 'error' }]).phase).toBe('error');
  });
  it('labels the control', () => {
    expect(toggleLabel('playing')).toBe('Pause');
    expect(toggleLabel('paused')).toBe('Play');
    expect(toggleLabel('loading')).toBe('Starting…');
  });
});

describe('listening screen helpers', () => {
  it('shows the painting while starting, playing and paused only', () => {
    expect(['choose', 'loading', 'playing', 'paused', 'ended', 'error'].filter((p) => isListening(p as never))).toEqual(['loading', 'playing', 'paused']);
  });
  it('rounds the time left to the nearest minute and is empty until the length is known', () => {
    expect(timeLeftLabel(NaN, 0)).toBe('');
    expect(timeLeftLabel(0, 0)).toBe('');
    expect(timeLeftLabel(600, 240)).toBe('About 6 minutes left');
    expect(timeLeftLabel(90, 0)).toBe('About 2 minutes left');
    expect(timeLeftLabel(60, 0)).toBe('About 1 minute left');
    expect(timeLeftLabel(600, 590)).toBe('Less than a minute left');
    expect(timeLeftLabel(600, 700)).toBe('Less than a minute left');
  });
  it('adds only the word Paused when paused', () => {
    expect(statusLine('playing', 'About 6 minutes left')).toBe('About 6 minutes left');
    expect(statusLine('paused', 'About 6 minutes left')).toBe('Paused · About 6 minutes left');
    expect(statusLine('paused', '')).toBe('Paused');
    expect(statusLine('loading', '')).toBe('');
  });
  it('keeps progress between 0 and 1', () => {
    expect(progressFraction(100, 25)).toBe(0.25);
    expect(progressFraction(100, 150)).toBe(1);
    expect(progressFraction(NaN, 5)).toBe(0);
    expect(progressFraction(100, -1)).toBe(0);
  });
});

describe('the sound is late or stops', () => {
  const loading = run([{ type: 'choose-eyes', eyes: 'open' }]);
  it('says so when the sound has not come, and Play tries again', () => {
    const late = reduce(loading, { type: 'late' });
    expect(late.phase).toBe('loading');
    expect(statusLine(late.phase, '', late.trouble)).toBe('Sound is late. Tap play to try again.');
    expect(toggleLabel(late.phase, late.trouble)).toBe('Play');
    expect(reduce(late, { type: 'retry' })).toEqual({ phase: 'loading', eyes: 'open' });
  });
  it('says so when the sound stops, and carries on when it plays again', () => {
    const playing = reduce(loading, { type: 'playing' });
    const stopped = reduce(playing, { type: 'stopped' });
    expect(stopped.phase).toBe('paused');
    expect(statusLine(stopped.phase, 'About 9 minutes left', stopped.trouble)).toBe('Sound stopped. Tap play to carry on.');
    expect(reduce(stopped, { type: 'playing' })).toEqual({ phase: 'playing', eyes: 'open' });
  });
  it('a failure while a retry is loading is a stop, not the error screen', () => {
    const stopped = reduce(reduce(loading, { type: 'playing' }), { type: 'stopped' });
    const retrying = reduce(stopped, { type: 'retry' });
    expect(retrying.phase).toBe('loading');
    expect(reduce(retrying, { type: 'stopped' })).toEqual({ phase: 'paused', eyes: 'open', trouble: 'stopped' });
  });
  it('shows nothing extra in the ordinary states', () => {
    expect(statusLine('playing', 'About 9 minutes left')).toBe('About 9 minutes left');
    expect(reduce(initialState, { type: 'late' })).toEqual(initialState);
    expect(reduce(loading, { type: 'retry' })).toEqual(loading);
  });
});
