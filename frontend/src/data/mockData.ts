import {
  ActivityEvent,
  Finding,
  GitHubRepository,
  RepairRecord,
  Scan,
  UserProfile,
} from '@/types';

export const DEMO_USER: UserProfile = {
  name: 'Alex Morgan',
  email: 'alex@acme-web.dev',
  role: 'Frontend Lead',
  avatarInitials: 'AM',
};

export const SAMPLE_SCANS: Scan[] = [
  {
    id: 'SCN-4028',
    websiteUrl: 'https://demo-storefront.example.com',
    websiteDomain: 'demo-storefront.example.com',
    date: '2026-12-16',
    startedAt: '09:42 AM',
    pagesTested: 24,
    pagesDiscovered: 26,
    pagesSkipped: 2,
    pageLimit: 25,
    crawlDepth: 3,
    viewports: ['desktop', 'tablet', 'mobile'],
    issuesFound: 7,
    status: 'completed',
    repoFullName: 'acme-dev/demo-storefront',
    branch: 'main',
    isSample: true,
    modules: [
      { category: 'functional', label: 'Functional Testing', status: 'completed', progress: 100, summary: '24 pages & 48 interactive flows checked' },
      { category: 'ui_visual', label: 'UI & Visual Testing', status: 'completed', progress: 100, summary: 'Desktop, tablet & mobile snapshots inspected' },
      { category: 'security', label: 'Security Testing', status: 'completed', progress: 100, summary: 'Headers, CSP & client bundle audited' },
      { category: 'accessibility', label: 'Accessibility Testing', status: 'completed', progress: 100, summary: 'WCAG contrast & landmark checks completed' },
      { category: 'ai_investigation', label: 'AI Investigation', status: 'completed', progress: 100, summary: 'Root-cause hypotheses prepared for 7 findings' },
    ],
  },
  {
    id: 'SCN-4025',
    websiteUrl: 'https://docs-portal.example.com',
    websiteDomain: 'docs-portal.example.com',
    date: '2026-12-15',
    startedAt: '04:15 PM',
    pagesTested: 18,
    pagesDiscovered: 18,
    pagesSkipped: 0,
    pageLimit: 25,
    crawlDepth: 2,
    viewports: ['desktop', 'mobile'],
    issuesFound: 4,
    status: 'completed',
    repoFullName: 'acme-dev/docs-portal',
    branch: 'main',
    isSample: true,
    modules: [
      { category: 'functional', label: 'Functional Testing', status: 'completed', progress: 100, summary: '18 pages checked' },
      { category: 'ui_visual', label: 'UI & Visual Testing', status: 'completed', progress: 100, summary: '2 viewports inspected' },
      { category: 'security', label: 'Security Testing', status: 'completed', progress: 100, summary: 'Headers & redirects checked' },
      { category: 'accessibility', label: 'Accessibility Testing', status: 'completed', progress: 100, summary: 'ARIA & focus order audited' },
      { category: 'ai_investigation', label: 'AI Investigation', status: 'completed', progress: 100, summary: '4 findings analyzed' },
    ],
  },
  {
    id: 'SCN-4021',
    websiteUrl: 'https://staging-app.example.com',
    websiteDomain: 'staging-app.example.com',
    date: '2026-12-14',
    startedAt: '11:08 AM',
    pagesTested: 12,
    pagesDiscovered: 15,
    pagesSkipped: 3,
    pageLimit: 15,
    crawlDepth: 2,
    viewports: ['desktop', 'tablet', 'mobile'],
    issuesFound: 5,
    status: 'completed',
    isSample: true,
    modules: [
      { category: 'functional', label: 'Functional Testing', status: 'completed', progress: 100, summary: '12 pages tested' },
      { category: 'ui_visual', label: 'UI & Visual Testing', status: 'completed', progress: 100, summary: '3 viewports checked' },
      { category: 'security', label: 'Security Testing', status: 'completed', progress: 100, summary: 'Response headers inspected' },
      { category: 'accessibility', label: 'Accessibility Testing', status: 'completed', progress: 100, summary: 'Contrast & labels audited' },
      { category: 'ai_investigation', label: 'AI Investigation', status: 'completed', progress: 100, summary: '5 hypotheses generated' },
    ],
  },
  {
    id: 'SCN-4017',
    websiteUrl: 'https://checkout-sandbox.example.com',
    websiteDomain: 'checkout-sandbox.example.com',
    date: '2026-12-12',
    startedAt: '02:30 PM',
    pagesTested: 6,
    pagesDiscovered: 10,
    pagesSkipped: 4,
    pageLimit: 25,
    crawlDepth: 2,
    viewports: ['desktop'],
    issuesFound: 2,
    status: 'failed',
    isSample: true,
    modules: [
      { category: 'functional', label: 'Functional Testing', status: 'failed', progress: 60, summary: 'Navigation timed out on /payment-confirm' },
      { category: 'ui_visual', label: 'UI & Visual Testing', status: 'completed', progress: 100, summary: '6 pages captured' },
      { category: 'security', label: 'Security Testing', status: 'completed', progress: 100, summary: 'Headers inspected' },
      { category: 'accessibility', label: 'Accessibility Testing', status: 'pending', progress: 0, summary: 'Skipped after navigation abort' },
      { category: 'ai_investigation', label: 'AI Investigation', status: 'completed', progress: 100, summary: '2 partial findings analyzed' },
    ],
  },
];

export const SAMPLE_FINDINGS: Finding[] = [
  {
    id: 'FND-101',
    scanId: 'SCN-4028',
    title: 'Checkout submit button throws unhandled TypeError when cart discount is null',
    category: 'functional',
    severity: 'critical',
    pageUrl: 'https://demo-storefront.example.com/checkout',
    confidence: 94,
    status: 'repair_ready',
    detectedAt: '2026-12-16 09:44',
    description:
      'Clicking "Complete Order" without applying a promo code triggers an unhandled TypeError in the client bundle and prevents form submission.',
    isSample: true,
    confirmedEvidence: {
      summary:
        'Playwright click action on button[data-testid="submit-order"] failed to trigger POST /api/orders. Console captured uncaught TypeError.',
      consoleLogs: [
        '[error] Uncaught TypeError: Cannot read properties of null (reading "amount") at CheckoutForm.tsx:118:29',
        '[warn] Form submission aborted before network dispatch',
      ],
      networkInfo: {
        method: 'GET',
        url: '/api/cart/summary',
        status: 200,
        durationMs: 84,
      },
      sourceFile: 'src/components/checkout/CheckoutForm.tsx',
      lineNumber: 118,
      screenshotPlaceholderLabel: 'Checkout page capture placeholder (SCN-4028)',
    },
    aiHypothesis: {
      status: 'completed',
      probableCause:
        'The order total calculation in CheckoutForm.tsx accesses `cart.discount.amount` directly without optional chaining when `cart.discount` is `null` from `/api/cart/summary`.',
      impact:
        'Users who do not apply a coupon code cannot complete checkout, blocking primary conversion flow.',
      recommendedSolution:
        'Guard `cart.discount` with optional chaining and a numeric fallback (`cart.discount?.amount ?? 0`) before calling `.toFixed(2)`.',
      investigationSteps: [
        'Inspected Playwright DOM trace and browser console stack trace at line 118.',
        'Cross-referenced `/api/cart/summary` JSON payload showing `"discount": null`.',
        'Located `CheckoutForm.tsx` in connected sample repository and verified unprotected property read.',
      ],
      filePath: 'src/components/checkout/CheckoutForm.tsx',
      suggestedCode: `const discountAmount = cart.discount?.amount ?? 0;\nconst finalTotal = Math.max(0, cart.subtotal - discountAmount);`,
      diffLines: [
        { type: 'context', oldLine: 115, newLine: 115, content: '  const handleSubmit = async (e: React.FormEvent) => {' },
        { type: 'context', oldLine: 116, newLine: 116, content: '    e.preventDefault();' },
        { type: 'removed', oldLine: 117, content: '    const discountAmount = cart.discount.amount;' },
        { type: 'removed', oldLine: 118, content: '    const finalTotal = cart.subtotal - discountAmount;' },
        { type: 'added', newLine: 117, content: '    const discountAmount = cart.discount?.amount ?? 0;' },
        { type: 'added', newLine: 118, content: '    const finalTotal = Math.max(0, cart.subtotal - discountAmount);' },
        { type: 'context', oldLine: 119, newLine: 119, content: '    await submitOrder({ cartId: cart.id, total: finalTotal });' },
      ],
      confidenceNote:
        'AI hypothesis based on observed stack trace and sample source file inspection. Verify edge cases around negative totals.',
    },
  },
  {
    id: 'FND-102',
    scanId: 'SCN-4028',
    title: 'Missing Content-Security-Policy and X-Frame-Options response headers',
    category: 'security',
    severity: 'high',
    pageUrl: 'https://demo-storefront.example.com/',
    confidence: 98,
    status: 'open',
    detectedAt: '2026-12-16 09:45',
    description:
      'Document responses from the origin server omit `Content-Security-Policy` and `X-Frame-Options` headers, increasing exposure to clickjacking and inline script injection.',
    isSample: true,
    confirmedEvidence: {
      summary:
        'HTTP response headers for `/` returned 200 OK without `content-security-policy`, `x-frame-options`, or `frame-ancestors` directive.',
      consoleLogs: [
        '[security-audit] Missing header: Content-Security-Policy',
        '[security-audit] Missing header: X-Frame-Options',
      ],
      networkInfo: {
        method: 'GET',
        url: 'https://demo-storefront.example.com/',
        status: 200,
        durationMs: 42,
      },
      sourceFile: 'vercel.json',
      lineNumber: 12,
      screenshotPlaceholderLabel: 'Response header inspection placeholder (SCN-4028)',
    },
    aiHypothesis: {
      status: 'completed',
      probableCause:
        'Static hosting headers configuration in `vercel.json` defines caching rules for `/assets/*` but omits security headers for HTML routes.',
      impact:
        'Pages can be embedded in third-party iframes and lack browser-enforced script origin restrictions.',
      recommendedSolution:
        'Add baseline security headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, and a restrictive `Content-Security-Policy`) to route headers.',
      investigationSteps: [
        'Verified HTTP response header snapshot from origin request.',
        'Checked repository hosting config for header middleware.',
      ],
      filePath: 'vercel.json',
      diffLines: [
        { type: 'context', oldLine: 10, newLine: 10, content: '  "headers": [' },
        { type: 'context', oldLine: 11, newLine: 11, content: '    { "source": "/(.*)", "headers": [' },
        { type: 'added', newLine: 12, content: '      { "key": "X-Frame-Options", "value": "DENY" },' },
        { type: 'added', newLine: 13, content: '      { "key": "X-Content-Type-Options", "value": "nosniff" },' },
        { type: 'context', oldLine: 12, newLine: 14, content: '      { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" }' },
      ],
      confidenceNote:
        'Header absence is confirmed from HTTP trace. Exact CSP directives should be validated against third-party scripts in staging.',
    },
  },
  {
    id: 'FND-103',
    scanId: 'SCN-4028',
    title: 'Pricing comparison table overflows viewport horizontally on 375px mobile width',
    category: 'ui_visual',
    severity: 'medium',
    pageUrl: 'https://demo-storefront.example.com/pricing',
    confidence: 91,
    status: 'repair_ready',
    detectedAt: '2026-12-16 09:46',
    description:
      'At 375px viewport width, the 4-column pricing matrix extends 112px beyond `document.documentElement.clientWidth`, causing horizontal page scroll.',
    isSample: true,
    confirmedEvidence: {
      summary:
        'Mobile layout measurement recorded `scrollWidth (487px) > clientWidth (375px)` on section#pricing-matrix.',
      consoleLogs: [
        '[layout-check] Horizontal overflow detected (+112px) at viewport 375x812',
      ],
      sourceFile: 'src/components/PricingTable.tsx',
      lineNumber: 44,
      screenshotPlaceholderLabel: 'Mobile viewport 375px overflow capture placeholder',
    },
    aiHypothesis: {
      status: 'completed',
      probableCause:
        'The table container uses `min-w-[480px]` without an `overflow-x-auto` wrapper or responsive stacked card layout below `md`.',
      impact:
        'Mobile visitors must pan horizontally and may miss plan comparison CTAs clipped off-screen.',
      recommendedSolution:
        'Wrap the table inside a `w-full overflow-x-auto` container and add `min-w-0` on parent flex/grid items.',
      investigationSteps: [
        'Measured computed bounding boxes of child grid cells at 375px.',
        'Identified fixed minimum width forcing parent container expansion.',
      ],
      filePath: 'src/components/PricingTable.tsx',
      diffLines: [
        { type: 'removed', oldLine: 44, content: '    <div className="rounded-2xl border border-slate-200">' },
        { type: 'added', newLine: 44, content: '    <div className="w-full overflow-x-auto rounded-2xl border border-slate-200">' },
        { type: 'context', oldLine: 45, newLine: 45, content: '      <table className="w-full min-w-[520px] text-left">' },
      ],
      confidenceNote:
        'Overflow measured directly in headless browser; verify horizontal scroll ergonomics on iOS Safari.',
    },
  },
  {
    id: 'FND-104',
    scanId: 'SCN-4028',
    title: 'Icon-only search button lacks accessible name and low contrast on secondary label',
    category: 'accessibility',
    severity: 'medium',
    pageUrl: 'https://demo-storefront.example.com/catalog',
    confidence: 96,
    status: 'verified',
    detectedAt: '2026-12-16 09:47',
    description:
      'axe-core detected a `button-name` violation on the header search trigger and a 3.1:1 contrast ratio on muted filter labels.',
    isSample: true,
    confirmedEvidence: {
      summary:
        'axe-core rule `button-name` flagged `<button class="search-trigger">` without inner text or `aria-label`.',
      consoleLogs: [
        '[axe-core] Serious: Buttons must have discernible text (button-name)',
        '[axe-core] Moderate: Elements must meet minimum color contrast ratio thresholds (3.12:1 < 4.5:1)',
      ],
      sourceFile: 'src/components/HeaderSearch.tsx',
      lineNumber: 29,
      screenshotPlaceholderLabel: 'Catalog header accessibility highlight placeholder',
    },
    aiHypothesis: {
      status: 'completed',
      probableCause:
        'The `<button>` renders only a `<Search />` SVG icon without `aria-label="Open search"`, and placeholder text uses `#9CB3AE` on `#FFFFFF`.',
      impact:
        'Screen reader users hear "button" with no context, and low-vision users may struggle to read filter labels.',
      recommendedSolution:
        'Add `aria-label="Search catalog"` to the icon button and darken secondary label token to `#5D706C` (contrast > 4.8:1).',
      investigationSteps: [
        'Parsed axe-core violation node selector `.search-trigger`.',
        'Calculated WCAG AA contrast ratio against `#FFFFFF` background.',
      ],
      filePath: 'src/components/HeaderSearch.tsx',
      diffLines: [
        { type: 'removed', oldLine: 29, content: '      <button type="button" onClick={onOpen} className="search-trigger">' },
        { type: 'added', newLine: 29, content: '      <button type="button" aria-label="Search catalog" onClick={onOpen} className="search-trigger">' },
        { type: 'context', oldLine: 30, newLine: 30, content: '        <Search className="h-4 w-4" aria-hidden="true" />' },
      ],
      confidenceNote:
        'Confirmed by axe-core rule engine and verified after patch on sample branch.',
    },
  },
  {
    id: 'FND-105',
    scanId: 'SCN-4025',
    title: 'API reference sidebar links return 404 for deprecated v1 endpoints',
    category: 'functional',
    severity: 'high',
    pageUrl: 'https://docs-portal.example.com/reference',
    confidence: 97,
    status: 'open',
    detectedAt: '2026-12-15 16:19',
    description:
      'Three navigation links in the API Reference sidebar resolve to HTTP 404 Not Found.',
    isSample: true,
    confirmedEvidence: {
      summary:
        'Crawler received HTTP 404 on `/reference/v1/webhooks`, `/reference/v1/tokens`, and `/reference/v1/events`.',
      consoleLogs: ['[network] GET /reference/v1/webhooks -> 404 Not Found'],
      networkInfo: {
        method: 'GET',
        url: '/reference/v1/webhooks',
        status: 404,
        durationMs: 31,
      },
      sourceFile: 'src/data/docsSidebar.ts',
      lineNumber: 62,
      screenshotPlaceholderLabel: 'Docs 404 state capture placeholder',
    },
    aiHypothesis: {
      status: 'completed',
      probableCause:
        'Sidebar manifest still points to `/reference/v1/*` after docs routes were moved under `/reference/v2/*` without redirects.',
      impact: 'Developers clicking sidebar links land on 404 pages.',
      recommendedSolution:
        'Update sidebar paths to `/reference/v2/*` or configure permanent 301 redirects.',
      investigationSteps: [
        'Checked HTTP status codes across all 18 crawled links.',
        'Matched broken slugs to active `/reference/v2/*` routes.',
      ],
      confidenceNote: '404 status verified; target v2 route mapping inferred from sitemap.',
    },
  },
  {
    id: 'FND-106',
    scanId: 'SCN-4021',
    title: 'Sticky announcement banner overlaps modal close button at 768px tablet breakpoint',
    category: 'ui_visual',
    severity: 'low',
    pageUrl: 'https://staging-app.example.com/signup',
    confidence: 86,
    status: 'investigating',
    detectedAt: '2026-12-14 11:12',
    description:
      'The top announcement bar uses `z-50` while the onboarding modal overlay uses `z-40`, obscuring the close button on tablet viewports.',
    isSample: true,
    confirmedEvidence: {
      summary:
        'Element hit-test at modal close icon coordinates intercepted by `div.promo-banner` (`z-index: 50`).',
      consoleLogs: ['[ui-check] Pointer click intercepted by overlapping element div.promo-banner'],
      screenshotPlaceholderLabel: 'Tablet 768px z-index overlap placeholder',
    },
    aiHypothesis: {
      status: 'pending',
      probableCause:
        'Z-index layering conflict between top banner (`z-50`) and dialog portal (`z-40`).',
      impact: 'Tablet users may have difficulty dismissing the modal via the top-right button.',
      recommendedSolution:
        'Raise modal backdrop/dialog stack above global banners (`z-50` -> `z-[60]`) or lower banner to `z-30`.',
      investigationSteps: [
        'Compared computed `z-index` values of `div.promo-banner` and `[role="dialog"]`.',
      ],
      confidenceNote:
        'Stacking order observed in DOM; source repository is not connected for this scan.',
    },
  },
];

export const SAMPLE_REPAIRS: RepairRecord[] = [
  {
    id: 'RPR-209',
    findingId: 'FND-101',
    findingTitle: 'Checkout submit button throws unhandled TypeError when cart discount is null',
    mode: 'github',
    repository: 'acme-dev/demo-storefront',
    originalBranch: 'main',
    repairBranch: 'bughunter/fix-checkout-null-discount',
    date: '2026-12-16',
    status: 'awaiting_approval',
    verificationResult: 'Pending',
    filePath: 'src/components/checkout/CheckoutForm.tsx',
    diffLines: SAMPLE_FINDINGS[0].aiHypothesis.diffLines,
    isSample: true,
    timeline: [
      { timestamp: '09:44 AM', label: 'Issue detected', detail: 'Functional test caught TypeError on /checkout', completed: true },
      { timestamp: '09:46 AM', label: 'AI patch generated', detail: 'Prepared optional chaining guard on cart.discount', completed: true },
      { timestamp: '09:47 AM', label: 'Awaiting developer approval', detail: 'Branch creation & verification wait for explicit approval', completed: false },
    ],
  },
  {
    id: 'RPR-204',
    findingId: 'FND-104',
    findingTitle: 'Icon-only search button lacks accessible name and low contrast on secondary label',
    mode: 'github',
    repository: 'acme-dev/demo-storefront',
    originalBranch: 'main',
    repairBranch: 'bughunter/a11y-search-button-label',
    date: '2026-12-15',
    status: 'verified',
    verificationResult: 'Passed',
    prUrl: 'https://github.com/acme-dev/demo-storefront/pull/142',
    filePath: 'src/components/HeaderSearch.tsx',
    diffLines: SAMPLE_FINDINGS[3].aiHypothesis.diffLines,
    isSample: true,
    testResults: [
      { suite: 'axe-core accessibility check (/catalog)', passed: 14, failed: 0, duration: '4.2s' },
      { suite: 'Playwright header keyboard navigation', passed: 6, failed: 0, duration: '2.8s' },
    ],
    timeline: [
      { timestamp: 'Yesterday 02:10 PM', label: 'Issue detected', detail: 'axe-core flagged button-name violation', completed: true },
      { timestamp: 'Yesterday 02:14 PM', label: 'Developer approved patch', detail: 'Created branch bughunter/a11y-search-button-label', completed: true },
      { timestamp: 'Yesterday 02:16 PM', label: 'Verification passed', detail: 'Re-ran axe-core & Playwright checks (0 violations)', completed: true },
      { timestamp: 'Yesterday 02:17 PM', label: 'Pull request opened', detail: 'PR #142 ready for repository merge', completed: true },
    ],
  },
  {
    id: 'RPR-198',
    findingId: 'FND-103',
    findingTitle: 'Pricing comparison table overflows viewport horizontally on 375px mobile width',
    mode: 'prompt',
    repository: 'Prompt-only (no repo branch)',
    originalBranch: '—',
    repairBranch: '—',
    date: '2026-12-15',
    status: 'suggested',
    verificationResult: 'Not Run',
    filePath: 'src/components/PricingTable.tsx',
    promptText:
      'Fix horizontal overflow on /pricing at 375px mobile width by wrapping the pricing table in a responsive overflow-x-auto container and ensuring parent flex containers allow min-w-0 shrinking.',
    isSample: true,
    timeline: [
      { timestamp: 'Yesterday 11:30 AM', label: 'Prompt generated', detail: 'Developer copied repair prompt for external editor', completed: true },
    ],
  },
];

export const SAMPLE_REPOSITORIES: GitHubRepository[] = [
  {
    id: 'repo-1',
    fullName: 'acme-dev/demo-storefront',
    defaultBranch: 'main',
    branches: ['main', 'staging', 'release/v2.4'],
    lastConnected: '2026-12-16 09:30',
    status: 'connected',
    permissions: ['Read repository contents', 'Create repair branches', 'Open pull requests'],
  },
  {
    id: 'repo-2',
    fullName: 'acme-dev/docs-portal',
    defaultBranch: 'main',
    branches: ['main', 'docs/v2-migration'],
    lastConnected: '2026-12-14 15:20',
    status: 'connected',
    permissions: ['Read repository contents', 'Create repair branches', 'Open pull requests'],
  },
];

export const SAMPLE_ACTIVITY: ActivityEvent[] = [
  {
    id: 'act-1',
    type: 'ai_investigation_completed',
    title: 'AI investigation completed for FND-101',
    description: 'Prepared root-cause hypothesis and suggested patch for CheckoutForm.tsx (sample)',
    timestamp: '12 mins ago',
    targetId: 'FND-101',
  },
  {
    id: 'act-2',
    type: 'finding_detected',
    title: '7 findings detected in SCN-4028',
    description: 'demo-storefront.example.com across 24 pages (sample)',
    timestamp: '18 mins ago',
    targetId: 'SCN-4028',
  },
  {
    id: 'act-3',
    type: 'scan_completed',
    title: 'Audit scan SCN-4028 completed',
    description: 'All 5 testing modules finished across Desktop, Tablet, Mobile',
    timestamp: '20 mins ago',
    targetId: 'SCN-4028',
  },
  {
    id: 'act-4',
    type: 'verification_completed',
    title: 'Verification passed for RPR-204',
    description: 'axe-core & Playwright re-checks passed on branch bughunter/a11y-search-button-label',
    timestamp: 'Yesterday',
    targetId: 'RPR-204',
  },
  {
    id: 'act-5',
    type: 'repair_approved',
    title: 'Repair RPR-204 approved by Alex Morgan',
    description: 'Sample pull request #142 opened against acme-dev/demo-storefront',
    timestamp: 'Yesterday',
    targetId: 'RPR-204',
  },
];
