import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { isIsoDate } from './accounting/xbrl';

export const getAnnualFacts = createServerFn({ method: 'GET' })
  .inputValidator(input => z.object({
    ticker: z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9.\-]{0,9}$/),
    asOfDate: z.string().refine(isIsoDate, 'Use a valid YYYY-MM-DD date.').optional(),
    years: z.number().int().min(1).max(30).optional(),
  }).parse(input))
  .handler(async ({ data }) => {
    const userAgent = process.env['SEC_USER_AGENT'];
    if (!userAgent) throw new Error('The SEC contact is not configured.');
    const { loadAnnualFacts } = await import('./accounting/xbrl.server');
    return loadAnnualFacts(data.ticker, {
      ...(data.asOfDate ? { asOfDate: data.asOfDate } : {}),
      ...(data.years ? { years: data.years } : {}),
    }, userAgent);
  });
export const getAccountingAssessment = createServerFn({ method: 'GET' })
  .inputValidator(input => z.object({
    ticker: z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9.-]{0,9}$/),
  }).parse(input))
  .handler(async ({ data }) => {
    const userAgent = process.env['SEC_USER_AGENT'];
    if (!userAgent) throw new Error('The SEC contact is not configured.');
    const { loadAccountingAssessment } = await import('./accounting/xbrl.server');
    return loadAccountingAssessment(data.ticker, userAgent, new Date().toISOString().slice(0, 10));
  });
