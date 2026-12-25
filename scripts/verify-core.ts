import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  getBranchSubjects,
  getSharedBranches,
  getSemesterCoverage,
  getBranchCoverageSummary,
  groupBranchSubjects,
} from '../lib/subjects';
import { evaluateRollEligibility } from '../lib/branch';
import { parseResourceMeta, groupByUnit, sortPYQs } from '../lib/resourceMeta';
import { searchCatalog } from '../lib/search';
import { sanitizeRedirect } from '../lib/safeRedirect';

let passed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`PASS  ${name}`);
  } catch (err: any) {
    console.error(`FAIL  ${name}`);
    console.error(`      ${err?.message}`);
    process.exitCode = 1;
  }
}

// 1. Academic catalog — NO silent Semester 4 fallback
test('getBranchSubjects returns undefined for unpublished semesters (1, 2, 3, 6, 7, 8)', () => {
  for (const sem of [1, 2, 3, 6, 7, 8]) {
    assert.equal(getBranchSubjects('CSE-AIML', sem), undefined, `Sem ${sem} must not fallback`);
    assert.equal(getSharedBranches('DBMS', sem).length, 0, `Shared branches Sem ${sem} must be empty`);
  }
});

test('getSemesterCoverage reflects real partial vs available vs coming_soon states', () => {
  assert.equal(getSemesterCoverage('CSE-AIML', 3).status, 'coming_soon');
  assert.equal(getSemesterCoverage('CSE-AIML', 4).status, 'available');
  assert.equal(getSemesterCoverage('CSE-AIML', 5).status, 'available');
  assert.equal(getSemesterCoverage('CSE', 5).status, 'partial');
  assert.equal(getSemesterCoverage('CSE', 5).subjectCount, 1);
  assert.equal(getSemesterCoverage('CSE-DS', 5).status, 'partial');
  assert.equal(getSemesterCoverage('IT', 5).status, 'partial');
  assert.equal(getBranchCoverageSummary('CSE').hasPartial, true);
  assert.equal(getBranchCoverageSummary('CSE-AIML').hasPartial, false);
});

test('groupBranchSubjects separates Core Theory, PE, OE, and Lab identically', () => {
  const g = groupBranchSubjects('CSE-AIML', 5)!;
  assert.equal(g.theory.length, 4);
  assert.equal(g.pe.length, 3);
  assert.equal(g.oe.length, 3);
  assert.equal(g.lab.length, 3);
  assert.equal(g.total, 13);
});

// 2. Intelligent search (zero AI)
test('searchCatalog("DBMS PYQs") returns Smart Jump to DBMS tab=pyq', () => {
  const res = searchCatalog('DBMS PYQs', { homeBranch: 'CSE-AIML', homeSemester: 5 });
  assert.ok(res.smartActions.length > 0, 'Expected smart jump');
  assert.ok(res.smartActions[0].href.includes('/subject/DBMS'), `Got ${res.smartActions[0].href}`);
  assert.ok(res.smartActions[0].href.includes('semester=4'));
  assert.ok(res.smartActions[0].href.includes('tab=pyq'));
});

test('searchCatalog("DBMS supply July 2024") and typo "DBMS suply" resolve accurately', () => {
  for (const q of ['DBMS supply July 2024', 'DBMS suply', 'DBMS supplementary papers']) {
    const res = searchCatalog(q, { homeBranch: 'CSE-AIML', homeSemester: 5 });
    assert.ok(res.smartActions.length > 0, `No smart action for "${q}"`);
    assert.ok(res.smartActions[0].href.includes('examType=supply'), `${q} -> ${res.smartActions[0].href}`);
    assert.ok(res.smartActions[0].href.includes('tab=pyq'));
  }
});

test('searchCatalog("DM") returns BOTH Discrete Mathematics and Disaster Management', () => {
  const res = searchCatalog('DM', { homeBranch: 'CSE-AIML', homeSemester: 5 });
  const ids = res.subjects.map((s) => s.href);
  assert.ok(ids.some((h) => h.includes('/subject/DM?')), 'Missing Discrete Mathematics');
  assert.ok(ids.some((h) => h.includes('/subject/OE-DM?')), 'Missing Disaster Management');
  const dm = res.subjects.find((s) => s.href.includes('/subject/DM?'))!;
  const oedm = res.subjects.find((s) => s.href.includes('/subject/OE-DM?'))!;
  assert.ok(dm.subtitle.includes('Sem 4'));
  assert.ok(oedm.subtitle.includes('Sem 5'));
  assert.ok(oedm.subtitle.includes('OE'));
});

test('searchCatalog handles CN Unit 2, Java lab record, DAA important questions, 2-2 DBMS, 3-1 CN', () => {
  const cn = searchCatalog('CN Unit 2', { homeBranch: 'CSE-AIML', homeSemester: 5 });
  assert.ok(cn.smartActions[0].href.includes('/subject/CN'));
  assert.ok(cn.smartActions[0].href.includes('unit=2'));

  const java = searchCatalog('Java lab record', { homeBranch: 'CSE-AIML', homeSemester: 5 });
  assert.ok(java.subjects[0].href.includes('OOPs-Java-Lab'));

  const daa = searchCatalog('DAA important questions', { homeBranch: 'CSE-AIML', homeSemester: 5 });
  assert.ok(daa.smartActions[0].href.includes('tab=qbank'));

  const dmQB = searchCatalog('Disaster Management question bank', { homeBranch: 'CSE-AIML', homeSemester: 5 });
  assert.ok(dmQB.smartActions[0].href.includes('OE-DM'));
  assert.ok(dmQB.smartActions[0].href.includes('tab=qbank'));

  const semDbms = searchCatalog('2-2 DBMS');
  assert.ok(semDbms.subjects.every((s) => s.semester === 4));

  const semCn = searchCatalog('3-1 CN');
  assert.ok(semCn.subjects.every((s) => s.semester === 5));
});

// 3. Resource filename normalization on real survey-results.json files
test('parseResourceMeta distinguishes July 2024 Regular vs Supplementary & never invents missing metadata', () => {
  const supply = parseResourceMeta('DBMS  II-II SUPLY JULY 2024.pdf', { mimeType: 'application/pdf', tab: 'PYQs' });
  assert.equal(supply.primaryTitle, 'July 2024');
  assert.equal(supply.examType, 'supply');
  assert.equal(supply.displayTitle, 'July 2024 · Supplementary');
  assert.equal(supply.regulation, null);

  const regular = parseResourceMeta('DBMS II-II Regular JULY-2024.pdf', { mimeType: 'application/pdf', tab: 'PYQs' });
  assert.equal(regular.primaryTitle, 'July 2024');
  assert.equal(regular.examType, 'regular');
  assert.equal(regular.displayTitle, 'July 2024 · Regular');

  const decJan = parseResourceMeta('DEC_JAN_25.jpeg', { mimeType: 'image/jpeg', tab: 'PYQs' });
  assert.equal(decJan.examType, 'unknown', 'Must not invent regular/supply');
  assert.equal(decJan.needsReview, true);

  const oct24 = parseResourceMeta('OCT_24.jpeg', { mimeType: 'image/jpeg', tab: 'PYQs' });
  assert.equal(oct24.examType, 'unknown');
  assert.equal(oct24.needsReview, true);

  const numeric = parseResourceMeta('1719283746501.jpg', { mimeType: 'image/jpeg', tab: 'PYQs' });
  assert.equal(numeric.needsReview, true);
  assert.equal(numeric.examYear, null);

  const numericOverride = parseResourceMeta('17827303099168970650951934637314', {
    mimeType: 'image',
    tab: 'PYQs',
    override: { title: '17827303099168970650951934637314' },
  });
  assert.equal(numericOverride.needsReview, true);
  assert.ok(!numericOverride.displayTitle.includes('17827303099168970650951934637314'));

  const camImg = parseResourceMeta('IMG_20260403_121000586', { mimeType: 'image', tab: 'notes' });
  assert.equal(camImg.needsReview, true);
  assert.equal(camImg.qualifier, '');

  const waImg = parseResourceMeta('IMG-20260629-WA0000', { mimeType: 'image', tab: 'notes' });
  assert.equal(waImg.needsReview, true);

  const underscores = parseResourceMeta('Computer_Networks_Question_Bank_ All units', {
    tab: 'qbank',
    override: { title: 'Computer_Networks_Question_Bank_ All units' },
  });
  assert.equal(underscores.displayTitle, 'Computer Networks Question Bank All units');
});

test('groupByUnit groups Unit 3 Normalization & Problems with Unit 3 and puts ARIES.pdf in Additional', () => {
  const surveyPath = path.join(process.cwd(), 'survey-results.json');
  const raw = JSON.parse(fs.readFileSync(surveyPath, 'utf8'));
  const dbmsNotes = raw
    .filter((f: any) => f.subject === 'DBMS' && f.tab === 'Notes')
    .map((f: any) => ({ meta: parseResourceMeta(f.fileName, { mimeType: f.mimeType, tab: 'Notes' }) }));

  const groups = groupByUnit(dbmsNotes);
  assert.equal(groups[0].title, 'Unit 1');
  assert.equal(groups[groups.length - 1].title, 'Additional resources');
  const unit3 = groups.find((g) => g.unit === 3)!;
  assert.ok(unit3.items.length === 4, `Expected 4 Unit 3 items, got ${unit3.items.length}`);
  assert.ok(unit3.items.some((i) => i.meta.rawName.includes('Normalization')));
  assert.ok(unit3.items.some((i) => i.meta.rawName.includes('Problems')));

  const dbmsPyqs = raw
    .filter((f: any) => f.subject === 'DBMS' && f.tab === 'PYQs')
    .map((f: any) => ({ meta: parseResourceMeta(f.fileName, { mimeType: f.mimeType, tab: 'PYQs' }) }));
  const sorted = sortPYQs(dbmsPyqs);
  assert.ok(sorted.some((p) => p.meta.displayTitle === 'July 2024 · Supplementary'));
  assert.ok(sorted.some((p) => p.meta.displayTitle === 'July 2024 · Regular'));
});

// 4. Roll number eligibility distinguishes typo vs unsupported batch
test('evaluateRollEligibility separates format typos from unsupported cohorts', () => {
  assert.equal(evaluateRollEligibility('24911A66J6').supported, true);
  assert.equal(evaluateRollEligibility('25915A0501').supported, true);
  assert.equal(evaluateRollEligibility('23911A6601').reason, 'unsupported_cohort');
  assert.equal(evaluateRollEligibility('23911A6601').validFormat, true);
  assert.equal(evaluateRollEligibility('24911').reason, 'format');
});

// 5. Safe redirect sanitization
test('sanitizeRedirect allows relative study paths and blocks open redirects', () => {
  assert.equal(
    sanitizeRedirect('/subject/DBMS?branch=CSE-AIML&semester=4&tab=pyq'),
    '/subject/DBMS?branch=CSE-AIML&semester=4&tab=pyq'
  );
  assert.equal(sanitizeRedirect('//evil.com/phish'), '/dashboard');
  assert.equal(sanitizeRedirect('https://evil.com'), '/dashboard');
  assert.equal(sanitizeRedirect('/login'), '/dashboard');
  assert.equal(sanitizeRedirect('javascript:alert(1)'), '/dashboard');
});

console.log(`\n${passed} tests passed.`);
