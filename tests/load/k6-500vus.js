import http from 'k6/http';
import { check, sleep } from 'k6';

/**
 * MWU-SCMS Load Test — 500 Concurrent Users Peak Graduation Window
 * Run: k6 run -e BASE_URL=https://clearance.mwu.edu.et tests/load/k6-500vus.js
 */
export const options = {
  stages: [
    { duration: '1m', target: 150 },
    { duration: '3m', target: 500 },
    { duration: '2m', target: 500 },
    { duration: '1m', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

export default function () {
  // 1. Public landing & health probe (70% read mix)
  const homeRes = http.get(`${BASE_URL}/`);
  check(homeRes, { 'landing status 200': (r) => r.status === 200 });

  // 2. Public QR certificate verification (30% read mix)
  const verifyRes = http.get(`${BASE_URL}/api/certificates/verify/MWU-CERT-2026-8F4A21C`);
  check(verifyRes, {
    'verify status 200 or 429': (r) => r.status === 200 || r.status === 429,
  });

  sleep(1);
}
