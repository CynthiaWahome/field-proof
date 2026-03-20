import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { join } from 'path';

// Manual env loader
function loadEnv() {
  try {
    const envPath = join(process.cwd(), '.env');
    const envContent = readFileSync(envPath, 'utf8');
    const lines = envContent.split('\n');
    for (const line of lines) {
      const [key, ...valueParts] = line.split('=');
      if (key && valueParts.length > 0) {
        process.env[key.trim()] = valueParts.join('=').trim().replace(/^"(.*)"$/, '$1');
      }
    }
  } catch (err) {
    console.error('Warning: .env file not found or unreadable');
  }
}

loadEnv();

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('Error: Missing Supabase credentials in .env');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function runSmokeTest() {
  const email = 'bomap90914@soco7.com';
  const password = 'TemporaryTestPassword123!';

  console.log(`--- Auth Smoke Test for: ${email} ---`);

  // 1. Test Registration
  console.log('1. Attempting Sign Up...');
  const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        first_name: 'Test',
        last_name: 'Worker'
      }
    }
  });

  if (signUpError) {
    if (signUpError.message.includes('already registered')) {
      console.log('Result: User already exists. Proceeding to Sign In test.');
    } else {
      console.error('FAIL: Sign Up error:', signUpError.message);
      return;
    }
  } else {
    console.log('SUCCESS: Sign Up initiated.');
  }

  // 2. Test Sign In
  console.log('2. Attempting Sign In...');
  const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
    email,
    password
  });

  if (signInError) {
    console.error('FAIL: Sign In error:', signInError.message);
    return;
  }
  console.log('SUCCESS: Sign In successful. User ID:', signInData.user.id);

  // 3. Test Authorization (The RLS Fix)
  console.log('3. Attempting to read user roles (RLS Test)...');
  const { data: roleData, error: roleError } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', signInData.user.id);

  if (roleError) {
    console.error('FAIL: 403 Forbidden / Authorization error:', roleError.message);
    return;
  }
  
  console.log('SUCCESS: Read role from database:', roleData);
  console.log('--- ALL AUTH TESTS PASSED ---');
}

runSmokeTest();
