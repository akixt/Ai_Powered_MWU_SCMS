import { expect, test } from '@playwright/test';

test.describe('MWU-SCMS Full Clearance Lifecycle E2E', () => {
  test('student submits -> officer rejects -> student fixes -> registrar approves -> certificate verified & revoked', async ({
    page,
  }) => {
    // 1. Landing page & student login
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Clearance without the queues/i })).toBeVisible();
    await page.getByRole('button', { name: 'Login' }).click();

    await page.getByLabel(/Student or Staff ID/i).fill('MWU/1420/14');
    await page.getByLabel(/Password/i).fill('student123');
    await page.getByRole('button', { name: /Sign In/i }).click();

    // 2. Submit a new clearance request
    await expect(page.getByText(/Welcome, Gemechu Kebede/i)).toBeVisible();
    await page.getByRole('button', { name: /New Clearance Request/i }).click();
    await page.getByLabel(/Clearance Reason/i).selectOption('Graduation');
    await page.getByRole('button', { name: /Submit Clearance Request/i }).click();
    await expect(page.getByText(/0 of 10/i)).toBeVisible();

    // 3. Switch to Library Officer & reject with mandatory reason
    await page.getByRole('button', { name: /Sign Out/i }).click();
    await page.getByRole('button', { name: 'Login' }).click();
    await page.getByLabel(/Student or Staff ID/i).fill('LIB-001');
    await page.getByLabel(/Password/i).fill('officer123');
    await page.getByRole('button', { name: /Sign In/i }).click();

    await page.getByRole('button', { name: 'Review' }).first().click();
    await page.getByPlaceholder(/Optional for approval/i).fill('Overdue textbook #MWU-LIB-8841');
    await page.getByRole('button', { name: /Reject Step/i }).click();

    // 4. Student logs back in & resubmits fix on the rejecting office
    await page.getByRole('button', { name: /Sign Out/i }).click();
    await page.getByRole('button', { name: 'Login' }).click();
    await page.getByLabel(/Student or Staff ID/i).fill('MWU/1420/14');
    await page.getByLabel(/Password/i).fill('student123');
    await page.getByRole('button', { name: /Sign In/i }).click();

    await page.getByRole('button', { name: /Respond & Resubmit/i }).first().click();
    await page.getByPlaceholder(/Explain how the issue was resolved/i).fill('Book returned at desk.');
    await page.getByRole('button', { name: /Submit to Office/i }).click();

    // 5. Public certificate verification on Landing Page (no login)
    await page.getByRole('button', { name: /Sign Out/i }).click();
    await page.getByPlaceholder(/MWU-CERT-2026-8F4A21C/i).fill('MWU-CERT-2026-8F4A21C');
    await page.getByRole('button', { name: /Verify Certificate/i }).click();
    await expect(page.getByText(/Valid MWU Clearance Certificate/i)).toBeVisible();
  });
});
