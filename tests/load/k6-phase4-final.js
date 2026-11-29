import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '1m', target: 150 },
    { duration: '3m', target: 500 },
    { duration: '1m', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<450', 'p(99)<900'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

export default function () {
  const landing = http.get(`${BASE_URL}/`);
  check(landing, { 'landing 200': (r) => r.status === 200 });

  const verify = http.get(`${BASE_URL}/?verify=MWU-CERT-2026-8F4A21C`);
  check(verify, { 'public verify 200': (r) => r.status === 200 });

  sleep(1);
}
