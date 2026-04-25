// src/reactor/__tests__/fixtures/plans.ts
// Test fixtures for domain-specific plans extracted from the historical reactor source.
// Production code should NOT import from this file.

import { PlanBuilder } from '../../Plan.js';

/**
 * Collect from all sources and enrich (PropTech/Vietnam domain plan).
 */
export const collectAndEnrich = new PlanBuilder<
  'collectBatdongsan' | 'collectNhatot' | 'enrichPipeline' | 'getStats'
>('collect-and-enrich')
  .describe('Collect properties from all sources, enrich, and get statistics')
  .step('collect-batdongsan', 'collectBatdongsan', {
    label: 'Collect from Batdongsan',
  })
  .step('collect-nhatot', 'collectNhatot', {
    label: 'Collect from Nhatot',
  })
  .step('enrich', 'enrichPipeline', {
    dependsOn: ['collect-batdongsan', 'collect-nhatot'],
    label: 'Enrich collected properties',
  })
  .step('stats', 'getStats', {
    dependsOn: ['enrich'],
    label: 'Get final statistics',
  })
  .build();

/**
 * Daily sync - quick collection and translation (PropTech domain plan).
 */
export const dailySync = new PlanBuilder<
  'collectBatdongsan' | 'translateProperties'
>('daily-sync')
  .describe('Quick daily sync: collect new listings and translate')
  .step('collect', 'collectBatdongsan', {
    params: { stage: 1, limit: 20 },
    label: 'Collect new listings',
  })
  .step('translate', 'translateProperties', {
    dependsOn: ['collect'],
    label: 'Translate to English/Russian',
  })
  .build();

/**
 * Full collection from both sources with city breakdown (PropTech domain plan).
 */
export const fullCollection = new PlanBuilder<
  'collectBatdongsan' | 'collectNhatot'
>('full-collection')
  .describe('Collect from all sources with full enrichment')
  .step('batdongsan-danang', 'collectBatdongsan', {
    params: { city: 'danang', stage: 2 },
    label: 'Batdongsan Da Nang',
  })
  .step('batdongsan-nhatrang', 'collectBatdongsan', {
    params: { city: 'nhatrang', stage: 2 },
    label: 'Batdongsan Nha Trang',
  })
  .step('nhatot-danang', 'collectNhatot', {
    params: { city: 'danang', stage: 2 },
    label: 'Nhatot Da Nang',
  })
  .step('nhatot-nhatrang', 'collectNhatot', {
    params: { city: 'nhatrang', stage: 2 },
    label: 'Nhatot Nha Trang',
  })
  .build();

/**
 * Enrichment only (PropTech domain plan).
 */
export const enrichOnly = new PlanBuilder<
  'translateProperties' | 'validateProperties'
>('enrich-only')
  .describe('Run enrichment pipeline on existing data')
  .step('translate', 'translateProperties', {
    label: 'Translate properties',
  })
  .step('validate', 'validateProperties', {
    dependsOn: ['translate'],
    label: 'Validate data quality',
  })
  .build();

/**
 * Statistics report (PropTech domain plan).
 */
export const statsReport = new PlanBuilder<'getStats'>('stats-report')
  .describe('Generate statistics report')
  .step('stats', 'getStats', {
    params: { groupBy: 'city' },
    label: 'Get statistics by city',
  })
  .build();

/**
 * City-level granular plans (for per-city collection tests).
 */
export const cityPlans = {
  batdongsanDanang: new PlanBuilder<'collectBatdongsan'>('batdongsan-danang')
    .step('collect', 'collectBatdongsan', {
      params: { city: 'danang', stage: 2 },
    })
    .build(),
  batdongsanNhatrang: new PlanBuilder<'collectBatdongsan'>('batdongsan-nhatrang')
    .step('collect', 'collectBatdongsan', {
      params: { city: 'nhatrang', stage: 2 },
    })
    .build(),
  nhatotDanang: new PlanBuilder<'collectNhatot'>('nhatot-danang')
    .step('collect', 'collectNhatot', {
      params: { city: 'danang', stage: 2 },
    })
    .build(),
  nhatotNhatrang: new PlanBuilder<'collectNhatot'>('nhatot-nhatrang')
    .step('collect', 'collectNhatot', {
      params: { city: 'nhatrang', stage: 2 },
    })
    .build(),
};
