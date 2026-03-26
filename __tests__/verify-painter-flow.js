import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const PORT = 8085;
const APP_URL = `http://localhost:${PORT}`;

(async () => {
  console.log('--- STARTING FULL END-TO-END VERIFICATION (V3) ---');
  
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  // Create dummy image for upload
  const dummyImgPath = path.join('/tmp', 'test-photo.jpg');
  fs.writeFileSync(dummyImgPath, Buffer.from('fake-image-data'));

  try {
    console.log('1. Setting up Mock Auth Session...');
    await page.goto(APP_URL);
    await page.evaluate(() => {
      const mockSession = {
        access_token: 'mock-token',
        token_type: 'bearer',
        expires_in: 3600,
        user: {
          id: '6b0f181e-d520-4c51-a1c2-eb2dc7bd4374',
          email: 'test@example.com',
          user_metadata: { full_name: 'Test Painter' },
          role: 'authenticated'
        }
      };
      localStorage.setItem('sb-gpuijtjzwbpmrzjidntm-auth-token', JSON.stringify(mockSession));
    });

    console.log('2. Verifying Painter Submission Form Steps...');
    await page.goto(`${APP_URL}/field_worker/submit`);
    await page.waitForSelector('h1:has-text("New Submission")');
    
    // Step 1: Before Photo
    console.log('   - Step 1 (Before Photo) visible.');
    await page.setInputFiles('input[type="file"]', dummyImgPath);
    await page.waitForTimeout(1000);
    const nextBtn1 = page.locator('button:has-text("Next")');
    await nextBtn1.click();

    // Step 2: After Photo
    await page.waitForSelector('h2:has-text("Step 2")');
    console.log('   - Step 2 (After Photo) visible.');
    await page.setInputFiles('input[type="file"]', dummyImgPath);
    await page.waitForTimeout(1000);
    await page.locator('button:has-text("Next")').click();

    // Step 3: Shop Details
    await page.waitForSelector('h2:has-text("Step 3")');
    console.log('   - Step 3 (Shop Details) visible.');
    await page.fill('input[placeholder*="Mama Njeri"]', 'Verification Shop');
    await page.locator('button:has-text("Next")').click();

    // Step 4: Dimensions
    await page.waitForSelector('h2:has-text("Step 4")');
    console.log('   - Step 4 (Dimensions) visible.');
    await page.fill('input[placeholder="Length"]', '10');
    await page.fill('input[placeholder="Height"]', '15');
    await page.locator('button:has-text("Review")').click();

    // Step 5: Review & Submit
    await page.waitForSelector('h2:has-text("Step 5")');
    console.log('   - Step 5 (Review) visible.');
    const submitBtn = page.locator('button:has-text("Submit")');
    if (await submitBtn.isEnabled()) {
      console.log('✅ Final Submit button is ENABLED after full data entry.');
    } else {
      throw new Error('Submit button remained disabled despite full data entry!');
    }

    console.log('3. Verifying Report Generation UI...');
    // We need to set a project in localStorage to bypass the ActiveProjectGuard
    await page.evaluate(() => {
      localStorage.setItem('active_project_id', '34701530-759c-4ea4-ab68-66a47672e10f');
    });
    
    await page.goto(`${APP_URL}/field_worker/report`);
    await page.waitForTimeout(2000);

    const reportTitle = await page.innerText('h1');
    console.log(`✅ Report Page Loaded: ${reportTitle}`);

    // Check for formats
    const pdfBtn = page.locator('button:has-text("Report (.pdf)")');
    const docxBtn = page.locator('button:has-text("Report (.docx)")');
    const pptxBtn = page.locator('button:has-text("Photos (.pptx)")');

    if (await pdfBtn.isVisible() && await docxBtn.isVisible() && await pptxBtn.isVisible()) {
      console.log('✅ All report formats (PDF, DOCX, PPTX) are present in UI.');
    } else {
      throw new Error('One or more report download buttons are missing!');
    }

    console.log('\n--- EMPIRICAL VERIFICATION SUCCESSFUL ---');

  } catch (err) {
    console.error('❌ VERIFICATION FAILED:', err.message);
    await page.screenshot({ path: '__tests__/e2e-failure.png' });
    process.exit(1);
  } finally {
    await browser.close();
    if (fs.existsSync(dummyImgPath)) fs.unlinkSync(dummyImgPath);
  }
})();
