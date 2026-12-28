import { supabase } from './supabase';
import { candidateModels } from './gemini';

type Check = { ready: boolean; message: string };
export type ServerStatus = {
  journal: Check;
  graph: Check;
  review: Check;
  intelligence: {
    ready: boolean;
    message: string;
    universeEnabled: boolean;
    workerCredentialsConfigured: boolean;
    deployedRevision: string | null;
    extractionModel: string;
    queuedJobs: number | null;
    runningJobs: number | null;
    failedJobs: number | null;
  };
};

export async function readServerStatus(): Promise<ServerStatus> {
  const migration = await supabase.rpc('account_security_version');
  if (migration.error || migration.data !== 1) {
    const storage = { ready: false, message: 'Account storage setup is incomplete. Apply the account-storage migration to this Supabase project.' };
    return {
      journal: storage,
      graph: storage,
      review: storage,
      intelligence: {
        ready: false,
        message: 'Intelligence health is unavailable until account storage is configured.',
        universeEnabled: process.env.UNIVERSE_ENABLED === 'true',
        workerCredentialsConfigured: Boolean(process.env.CRON_SECRET && process.env.SUPABASE_SERVICE_ROLE_KEY),
        deployedRevision: process.env.VERCEL_GIT_COMMIT_SHA || null,
        extractionModel: candidateModels()[0],
        queuedJobs: null,
        runningJobs: null,
        failedJobs: null,
      },
    };
  }
  // Requests use the verified account's database client and RLS. Only service
  // readiness is returned, never journal contents or credentials.
  const [items, edges, queued, running, failed] = await Promise.all([
    supabase.from('extracted_items').select('id', { head: true }).limit(1),
    supabase.from('graph_edges').select('id', { head: true }).limit(1),
    supabase.from('universe_jobs').select('state', { head: true, count: 'exact' }).eq('state', 'queued'),
    supabase.from('universe_jobs').select('state', { head: true, count: 'exact' }).eq('state', 'running'),
    supabase.from('universe_jobs').select('state', { head: true, count: 'exact' }).eq('state', 'failed'),
  ]);
  const journal = { ready: !items.error, message: items.error ? 'Journal storage could not be read. Check the Supabase schema and account policies.' : 'Journal storage is reachable.' };
  const graph = { ready: journal.ready && !edges.error, message: !journal.ready || edges.error ? 'Connections storage could not be read. Check the graph_edges table and account policies.' : 'Connections storage is reachable. Connections appear as you save moments.' };
  const review = !journal.ready ? journal : process.env.GEMINI_API_KEY?.trim()
    ? { ready: true, message: 'AI key is configured. Reflections also require an available Gemini model and quota.' }
    : { ready: false, message: 'Add GEMINI_API_KEY to the August Vercel project\'s Production environment, then redeploy.' };
  const intelligenceSchemaError = queued.error || running.error || failed.error;
  const intelligence = {
    ready: !intelligenceSchemaError,
    message: intelligenceSchemaError
      ? 'Activity memory storage is unavailable. Apply the Universe migration and verify account policies.'
      : 'Activity memory storage is reachable; job counts below are scoped to this signed-in account.',
    universeEnabled: process.env.UNIVERSE_ENABLED === 'true',
    workerCredentialsConfigured: Boolean(process.env.CRON_SECRET && process.env.SUPABASE_SERVICE_ROLE_KEY),
    deployedRevision: process.env.VERCEL_GIT_COMMIT_SHA || null,
    extractionModel: candidateModels()[0],
    queuedJobs: intelligenceSchemaError ? null : queued.count ?? 0,
    runningJobs: intelligenceSchemaError ? null : running.count ?? 0,
    failedJobs: intelligenceSchemaError ? null : failed.count ?? 0,
  };
  return { journal, graph, review, intelligence };
}
