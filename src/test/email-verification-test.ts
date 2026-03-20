import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { join } from 'path';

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
    console.error('Warning: .env file not found');
  }
}

loadEnv();

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('Error: Missing Supabase credentials');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Use a real test email - you can change this
const TEST_EMAIL = process.argv[2] || 'testuser' + Date.now() + '@gmail.com';
const TEST_PASSWORD = 'TestPassword123!';

async function runEmailVerificationTest() {
  console.log('=== Email Verification Flow Test ===\n');
  console.log(`Test email: ${TEST_EMAIL}\n`);

  // 1. Sign up
  console.log('1. Testing sign up...');
  const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
    email: TEST_EMAIL,
    password: TEST_PASSWORD,
    options: {
      data: { first_name: 'Test', last_name: 'User' },
      emailRedirectTo: 'http://localhost:8081/login',
    },
  });

  if (signUpError) {
    console.log('Sign up error:', signUpError.message);
    if (signUpError.message.includes('already registered')) {
      console.log('User already exists.\n');
    } else {
      console.log('Skipping signup test due to error.\n');
    }
  } else {
    console.log('✓ Sign up successful');
    console.log('  User ID:', signUpData.user?.id);
    console.log('  Email confirmation required:', !signUpData.user?.email_confirmed_at);
    console.log('  VERIFICATION EMAIL SHOULD BE SENT TO: ' + TEST_EMAIL);
  }

  // 2. Try to sign in
  console.log('\n2. Testing login (before verification)...');
  const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
    email: TEST_EMAIL,
    password: TEST_PASSWORD,
  });

  if (signInError) {
    console.log('✗ Login failed:', signInError.message);
  } else {
    console.log('✓ Login successful (user can login before verification)');
    console.log('  Email verified:', signInData.user?.email_verified);
  }

  // 3. Test RLS access to user_roles
  if (signInData?.user) {
    console.log('\n3. Testing RLS access to user_roles...');
    const { data: roleData, error: roleError } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', signInData.user.id);

    if (roleError) {
      console.log('✗ RLS error:', roleError.message);
    } else {
      console.log('✓ RLS access successful, role:', roleData);
    }
  }

  // 4. Test resend verification email
  console.log('\n4. Testing resend verification email...');
  const { error: resendError } = await supabase.auth.resend({
    type: 'signup',
    email: TEST_EMAIL,
  });

  if (resendError) {
    console.log('✗ Resend failed:', resendError.message);
  } else {
    console.log('✓ Verification email resent successfully!');
    console.log('  CHECK YOUR EMAIL INBOX FOR: ' + TEST_EMAIL);
  }

  console.log('\n=== Manual Test Required ===');
  console.log('1. Check email inbox for: ' + TEST_EMAIL);
  console.log('2. Click the verification link');
  console.log('3. The app should redirect and show success');
  console.log('4. Then try logging in');
}

runEmailVerificationTest();