import { describe, it, expect } from 'vitest';
import { deliverableKind, submitNeeds } from '../src/lib/creator/tasks.js';

describe('what a creator sends for a deliverable', () => {
    it('reads the kind from taskType, then the title', () => {
        expect(deliverableKind({ taskType: 'story', title: 'Reel day' })).toBe('story');
        expect(deliverableKind({ title: 'Instagram Story 1' })).toBe('story');
        expect(deliverableKind({ title: 'Collab Reel' })).toBe('reel');
        expect(deliverableKind({ title: 'Feed post' })).toBe('content_post');
        expect(deliverableKind({ title: 'Something else' })).toBe(null);
    });

    it('a reel needs its link, a story a screenshot, the rest either', () => {
        expect(submitNeeds({ taskType: 'reel' })).toBe('link');
        expect(submitNeeds({ taskType: 'story' })).toBe('screenshot');
        expect(submitNeeds({ taskType: 'content_post' })).toBe('either');
        expect(submitNeeds({})).toBe('either');
    });
});
