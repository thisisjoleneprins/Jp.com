import { defineMiddleware } from 'astro:middleware';
import { runWithRequestStore } from './lib/server/request-store';

/** Gives every request its own content memo (and room for a Studio preview overlay). */
export const onRequest = defineMiddleware((_ctx, next) => runWithRequestStore(() => next()));
