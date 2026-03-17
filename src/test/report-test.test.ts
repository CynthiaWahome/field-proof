import { test, expect } from 'vitest';
import { supabase } from '../integrations/supabase/client';
import { generateDailyDocx } from '../lib/report-daily-docx';
import { generatePhotoPptx } from '../lib/report-photo-pptx';

test('fetch data and test report generation for 11/03/2026', async () => {
  const { data, error } = await supabase
    .from('submissions')
    .select('*');
    
  console.log('Error:', error);
  console.log('Total submissions:', data?.length);
  
  if (data && data.length > 0) {
    const dates = data.map((d: any) => d.created_at.substring(0, 10));
    console.log('Available dates:', Array.from(new Set(dates)));
  }

  // Test docx generation with a fake submission
  const fakeSubmission = {
    entry_number: 1,
    shop_name: 'Test Shop',
    shop_phone: null,
    length_ft: 10,
    height_ft: 10,
    sq_feet: 100,
    latitude: 0,
    longitude: 0,
    location_name: 'Test Location',
    before_photo_url: 'https://placehold.co/150x150.png',
    after_photo_url: 'https://placehold.co/150x150.png',
  };
  
  try {
    const docxBlob = await generateDailyDocx([fakeSubmission], 'Test Area', 'Test FieldWorker', '11/03/2026');
    console.log('DOCX Blob generated successfully:', docxBlob.size, 'bytes');
    
    const pptxBlob = await generatePhotoPptx([fakeSubmission], 'Test FieldWorker', '11/03/2026');
    console.log('PPTX Blob generated successfully:', pptxBlob.size, 'bytes');
  } catch (e: any) {
    console.error('Report generation failed:', e);
    throw e;
  }
});
