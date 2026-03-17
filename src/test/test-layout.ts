import { generateDailyDocx } from '../lib/report-daily-docx.js';
import * as fs from 'fs';

async function main() {
  const fakeSubmission = {
    entry_number: 1,
    shop_name: 'Test Portrait Aspect Ratio Shop',
    shop_phone: null,
    length_ft: 10,
    height_ft: 10,
    sq_feet: 100,
    latitude: 0,
    longitude: 0,
    location_name: 'Test Location',
    before_photo_url: 'https://placehold.co/1080x1920.png', // Huge Portrait
    after_photo_url: 'https://placehold.co/1920x1080.png', // Huge Landscape
  };
  
  try {
    const docxBlob = await generateDailyDocx([fakeSubmission as any], 'Test Area', 'Test FieldWorker', '11/03/2026');
    const arrayBuffer = await docxBlob.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    fs.writeFileSync('/tmp/test-layout.docx', buffer);
    console.log('DOCX Blob generated successfully:', buffer.length, 'bytes');
  } catch (e: any) {
    console.error('Report generation failed:', e);
  }
}

main();
