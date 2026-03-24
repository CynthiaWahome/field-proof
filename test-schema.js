import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
dotenv.config({ path: '.env' });
const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY);
async function run() {
  const { data, error } = await supabase.from('field_worker_projects').select('*').limit(1);
  console.log("Error:", error);
  if (data) console.log("Data columns:", data.length > 0 ? Object.keys(data[0]) : "No rows");
}
run();
