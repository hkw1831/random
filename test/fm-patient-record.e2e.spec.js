const { expect, test } = require('@playwright/test');

async function createPatient(page, name = 'Test Patient') {
    await page.goto('/fm-patient-record.html');
    await page.locator('#patient-search').fill(name);
    await page.locator('#create-patient').click();
    await expect(page.locator('#state-dialog')).not.toHaveAttribute('open', '');
}

async function openStateDialog(page) {
    await page.locator('.clear-button').click();
    await expect(page.locator('#state-dialog')).toHaveAttribute('open', '');
}

async function markPointGreen(page, key) {
    const point = page.locator(`.point[data-key="${key}"]`);
    const box = await point.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 28, box.y + box.height / 2 - 28);
    await page.mouse.up();
    await expect(point).toHaveClass(/palpation-green/);
}

async function markPoint(page, key, deltaY, expectedClass) {
    const point = page.locator(`.point[data-key="${key}"]`);
    const box = await point.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 32, box.y + box.height / 2 + deltaY);
    await page.mouse.up();
    await expect(point).toHaveClass(expectedClass);
}

const pointColors = {
    grey: { deltaY: 20, className: /palpation-grey/ },
    yellow: { deltaY: 0, className: /palpation-yellow/ },
    green: { deltaY: -32, className: /palpation-green/ },
    red: { deltaY: -64, className: /palpation-red/ }
};

async function clearPoint(page, key) {
    const point = page.locator(`.point[data-key="${key}"]`);
    const box = await point.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 36);
    await page.mouse.up();
    await expect(point).not.toHaveClass(/palpation-(grey|yellow|green|red)/);
}

async function switchLayout(page, layout) {
    const trigger = page.locator('.clear-button');
    const triggerBox = await trigger.boundingBox();
    await page.mouse.move(triggerBox.x + triggerBox.width / 2, triggerBox.y + triggerBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(triggerBox.x + triggerBox.width / 2, triggerBox.y + triggerBox.height / 2 + 20);
    await expect(page.locator('#guide-dialog')).toHaveAttribute('open', '');

    const target = page.locator(`button[data-layout="${layout}"]`);
    const targetBox = await target.boundingBox();
    await page.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + targetBox.height / 2);
    await page.mouse.up();
    await expect(page).toHaveURL(new RegExp(`#${layout}$`));
}

async function dragPsdcDebug(page, label, deltaY) {
    const box = await label.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + deltaY);
    await page.mouse.up();
}

test('creates a patient, saves details, and keeps visits separate', async ({ page }) => {
    await createPatient(page);
    await page.locator('.patient-details-button').click();
    await page.locator('#occupation').fill('Teacher');
    await page.locator('#history').fill('Shoulder discomfort');
    await page.locator('#close-patient-details').click();

    await page.locator('.treatment-number-button').click();
    await page.locator('button[data-treatment-number="02"]').click();
    await expect(page.locator('.treatment-number-button')).toHaveText('02');
    await page.locator('.patient-details-button').click();
    await page.locator('#occupation').fill('Designer');
    await page.locator('#close-patient-details').click();

    const visits = await page.evaluate(() => JSON.parse(localStorage.getItem('fm-patient-record-patients'))['Test Patient'].visits);
    expect(visits['01'].patientDetails.occupation).toBe('Teacher');
    expect(visits['01'].patientDetails.history).toBe('Shoulder discomfort');
    expect(visits['02'].patientDetails.occupation).toBe('Designer');
});

test('marks a colored point, toggles its cross, and restores it after reload', async ({ page }) => {
    await createPatient(page);
    const key = 'an-cp1-lt';
    await markPointGreen(page, key);
    await page.locator(`.point[data-key="${key}"]`).click();
    await expect(page.locator('#treatment-result-dialog')).not.toHaveAttribute('open', '');
    await expect(page.locator(`.point[data-key="${key}"] .point-treatment-result`)).toHaveText('X');

    await page.reload();
    await expect(page.locator(`.point[data-key="${key}"]`)).toHaveClass(/palpation-green/);
    await expect(page.locator(`.point[data-key="${key}"] .point-treatment-result`)).toHaveText('X');
    await page.locator(`.point[data-key="${key}"]`).click();
    await expect(page.locator(`.point[data-key="${key}"] .point-treatment-result`)).toHaveText('');
});

test('point gesture dot is centered on the viewport', async ({ page }) => {
    await createPatient(page);
    const point = page.locator('.point[data-key="an-cp1-lt"]');
    const box = await point.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();

    const dotBox = await page.locator('.gesture-dot').boundingBox();
    expect(Math.abs(dotBox.x + dotBox.width / 2 - 1280 / 2)).toBeLessThan(1);
    expect(Math.abs(dotBox.y + dotBox.height / 2 - 900 / 2)).toBeLessThan(1);
    await page.mouse.up();
});

test('left and right swipes mark the same palpation state without an outer circle', async ({ page }) => {
    await createPatient(page);
    const swipePoint = async (key, deltaX) => {
        const point = page.locator(`.point[data-key="${key}"]`);
        const box = await point.boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width / 2 + deltaX, box.y + box.height / 2 - 28);
        await page.mouse.up();
        await expect(point).toHaveClass(/palpation-green/);
    };

    await swipePoint('an-cp1-lt', 28);
    await swipePoint('an-cp1-rt', -28);

    const result = await page.evaluate(() => {
        const point = document.querySelector('.point[data-key="an-cp1-lt"]');
        const saved = JSON.parse(localStorage.getItem('fm-patient-record-patients'))['Test Patient'].visits['01'].points;
        return {
            outerCircle: getComputedStyle(point, '::after').content,
            movement: saved['an-cp1-lt'].movement
        };
    });
    expect(result.outerCircle).toBe('none');
    expect(result.movement).toBeUndefined();
});

test('reserves and renders position and hand fields for points', async ({ page }) => {
    await createPatient(page);
    const point = page.locator('.point[data-key="an-cp1-lt"]');
    await expect(point.locator('.point-field-position')).toHaveText('S');
    await expect(point.locator('.point-field-hand')).toHaveText('K');

    const fields = await page.evaluate(() => {
        const saved = JSON.parse(localStorage.getItem('fm-patient-record-patients'))['Test Patient'].visits['01'].points;
        return saved['an-cp1-lt'];
    });
    expect(fields.position).toBe('S');
    expect(fields.hand).toBe('K');
});

test('keeps neighboring point fields inside their own cells', async ({ page }) => {
    await createPatient(page);
    const leftPoint = page.locator('.point[data-key="an-cp1-lt"]');
    const rightPoint = page.locator('.point[data-key="an-cp1-rt"]');
    await expect(leftPoint.locator('.point-field-hand')).toHaveText('K');
    await expect(rightPoint.locator('.point-field-position')).toHaveText('S');

    const leftBox = await leftPoint.boundingBox();
    const rightBox = await rightPoint.boundingBox();
    const handBox = await leftPoint.locator('.point-field-hand').boundingBox();
    const positionBox = await rightPoint.locator('.point-field-position').boundingBox();
    expect(handBox.x + handBox.width).toBeLessThanOrEqual(leftBox.x + leftBox.width);
    expect(positionBox.x).toBeGreaterThanOrEqual(rightBox.x);
});

test('top and bottom column labels have independent names and guides', async ({ page }) => {
    await createPatient(page);
    const topLabel = page.locator('.column-label[data-edge="top"][data-location-key="top:L|AN"]');
    const bottomLabel = page.locator('.column-label[data-edge="bottom"][data-location-key="bottom:L|AM"]');
    const unnamedLabel = page.locator('.column-label[data-edge="top"][data-location-key="top:ME"]');
    await expect(topLabel).toHaveAttribute('data-name', 'p-s-lt');
    await expect(bottomLabel).toHaveAttribute('data-name', 's-am-lt');
    await expect(unnamedLabel).toHaveAttribute('data-name', 'p-f');

    await topLabel.click();
    await expect(topLabel).toHaveClass(/location-marked/);
    await expect(page.locator('#gesture-point-name')).toBeHidden();
    await expect(page.locator('.point[data-key="an-cp1-lt"]')).toHaveClass(/guided/);
    await expect(page.locator('.point[data-key="an-cp1-rt"]')).toHaveClass(/guided/);
    await expect(bottomLabel).not.toHaveClass(/location-marked/);

    await bottomLabel.click();
    await expect(topLabel).toHaveClass(/location-marked/);
    await expect(bottomLabel).toHaveClass(/location-marked/);
    await expect(page.locator('#gesture-point-name')).toBeHidden();
    await expect(page.locator('.point[data-key="an-me-cp1-lt"]')).not.toHaveClass(/guided/);
});

test('persists selected PSDC borders per treatment after reload', async ({ page }) => {
    await createPatient(page);
    const topLabel = page.locator('.column-label[data-edge="top"][data-location-key="top:L|AN"]');
    const bottomLabel = page.locator('.column-label[data-edge="bottom"][data-location-key="bottom:L|AM"]');

    await topLabel.click();
    await bottomLabel.click();
    const selectionsBeforeReload = await page.evaluate(() => JSON.parse(localStorage.getItem('fm-patient-record-patients'))['Test Patient'].visits['01'].locationMarks);
    expect(selectionsBeforeReload).toEqual(['top:L|AN', 'bottom:L|AM']);
    await page.reload();
    const selectionsAfterReload = await page.evaluate(() => JSON.parse(localStorage.getItem('fm-patient-record-patients'))['Test Patient'].visits['01'].locationMarks);
    expect(selectionsAfterReload).toEqual(['top:L|AN', 'bottom:L|AM']);
    await expect(topLabel).toHaveClass(/location-marked/);
    await expect(bottomLabel).toHaveClass(/location-marked/);

    await page.locator('.treatment-number-button').click();
    await page.locator('button[data-treatment-number="02"]').click();
    await expect(topLabel).not.toHaveClass(/location-marked/);
    await expect(bottomLabel).not.toHaveClass(/location-marked/);

    await page.locator('.treatment-number-button').click();
    await page.locator('button[data-treatment-number="01"]').click();
    await expect(topLabel).toHaveClass(/location-marked/);
    await expect(bottomLabel).toHaveClass(/location-marked/);
});

test('PSDC horizontal point scores update gradients and toggle debug totals', async ({ page }) => {
    await createPatient(page);
    await page.evaluate(() => {
        psdc.top['L|AN'].hori = ['an-cp1-lt'];
        psdc.top['R|AN'].hori = ['an-cp1-rt'];
        psdc.top['R|RE'].hori = ['an-cp2-lt', 'an-cp2-rt'];
        psdc.top['L|RE'].hori = [];
        psdc.top['L|AN'].long = ['an-cp1-lt'];
        psdc.top['R|AN'].long = [];
        applyPsdcScores();
    });

    await markPoint(page, 'an-cp1-lt', -64, /palpation-red/);
    await markPoint(page, 'an-cp1-rt', -32, /palpation-green/);
    await markPoint(page, 'an-cp2-lt', -32, /palpation-green/);
    await markPoint(page, 'an-cp2-rt', -32, /palpation-green/);

    const leftLabel = page.locator('.column-label[data-edge="top"][data-location-key="top:L|AN"]');
    const rightLabel = page.locator('.column-label[data-edge="top"][data-location-key="top:R|AN"]');
    const middleLabel = page.locator('.column-label[data-edge="top"][data-location-key="top:R|RE"]');
    const zeroLabel = page.locator('.column-label[data-edge="top"][data-location-key="top:L|RE"]');
    await expect(leftLabel).toHaveAttribute('data-score', '9');
    await expect(rightLabel).toHaveAttribute('data-score', '2');
    await expect(middleLabel).toHaveAttribute('data-score', '4');
    await expect(zeroLabel).toHaveAttribute('data-score', '0');
    const leftBackground = await leftLabel.evaluate(label => label.style.background);
    const rightBackground = await rightLabel.evaluate(label => label.style.background);
    const middleBackground = await middleLabel.evaluate(label => label.style.background);
    expect(leftBackground).toContain('linear-gradient');
    expect(rightBackground).toContain('linear-gradient');
    expect(middleBackground).toContain('linear-gradient');
    expect(await zeroLabel.evaluate(label => label.style.background)).toBe('');
    const leftColor = leftBackground.match(/rgba?\((\d+), (\d+), (\d+)/);
    expect(leftColor).not.toBeNull();
    expect(Number(leftColor[1])).toBeGreaterThan(Number(leftColor[2]));
    expect(Number(leftColor[1])).toBeGreaterThan(Number(leftColor[3]));
    const rightColor = rightBackground.match(/rgba?\((\d+), (\d+), (\d+)/);
    expect(rightColor).not.toBeNull();
    expect(Number(rightColor[1])).toBeGreaterThan(Number(rightColor[3]));
    expect(Number(rightColor[2])).toBeGreaterThan(Number(rightColor[3]));
    const middleColor = middleBackground.match(/rgba?\((\d+), (\d+), (\d+)/);
    expect(middleColor).not.toBeNull();
    expect(Number(middleColor[2])).toBeGreaterThan(Number(middleColor[1]));
    expect(Number(middleColor[2])).toBeGreaterThan(Number(middleColor[3]));

    await leftLabel.click();
    await expect(page.locator('#gesture-point-name')).toBeHidden();
    await expect(page.locator('.point[data-key="an-cp1-lt"]')).toHaveClass(/guided/);
    await expect(page.locator('.point[data-key="an-cp1-rt"]')).not.toHaveClass(/guided/);

    await leftLabel.click();
    await expect(leftLabel).not.toHaveClass(/location-marked/);
    await expect(page.locator('.point[data-key="an-cp1-lt"]')).not.toHaveClass(/guided/);
    await leftLabel.click();

    const point = page.locator('.point[data-key="an-cp1-lt"]');
    const box = await point.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 32, box.y + box.height / 2 - 32);
    await expect(leftLabel).toHaveAttribute('data-score', '2');
    await page.mouse.up();
    await expect(leftLabel).toHaveAttribute('data-score', '2');
});

test('directional PSDC drags temporarily highlight scoring points and keep the debug text transparent', async ({ page }) => {
    await createPatient(page);
    await page.evaluate(() => {
        psdc.top['L|AN'].hori = ['an-cp1-lt', 'an-cp1-rt'];
        psdc.bottom['L|AN'].hori = ['an-cp2-lt'];
        applyPsdcScores();
    });
    await markPoint(page, 'an-cp1-lt', -64, /palpation-red/);

    const topLabel = page.locator('.column-label[data-edge="top"][data-location-key="top:L|AN"]');
    await dragPsdcDebug(page, topLabel, 20);
    await expect(page.locator('.point[data-key="an-cp1-lt"]')).toHaveClass(/psdc-debug/);
    await expect(page.locator('.point[data-key="an-cp1-rt"]')).toHaveClass(/psdc-debug/);
    const debugOverlayColor = await page.locator('.point[data-key="an-cp1-lt"]').evaluate(point => getComputedStyle(point, '::after').backgroundColor);
    expect(debugOverlayColor).toBe('rgba(156, 163, 175, 0.4)');
    await expect(page.locator('#gesture-point-name')).toHaveText('p-s-lt · 9an-cp1-lt · 9');
    await expect(topLabel).not.toHaveClass(/location-marked/);
    await expect(page.locator('#gesture-point-name')).toHaveClass(/persistent/);
    await expect(page.locator('#gesture-point-name')).toHaveCSS('text-align', 'center');
    await expect(page.locator('.score-debug-title')).toHaveCSS('text-align', 'center');
    await expect(page.locator('.score-debug-points')).toHaveCSS('text-align', 'left');
    await expect(page.locator('.score-debug-point')).toHaveCSS('white-space', 'nowrap');
    await expect(page.locator('#gesture-point-name')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await page.waitForTimeout(2100);
    await expect(page.locator('#gesture-point-name')).toBeVisible();

    await dragPsdcDebug(page, topLabel, 20);
    await expect(page.locator('.point[data-key="an-cp1-lt"]')).not.toHaveClass(/psdc-debug/);
    await expect(page.locator('#gesture-point-name')).toBeHidden();
    const storedMarks = await page.evaluate(() => JSON.parse(localStorage.getItem('fm-patient-record-patients'))['Test Patient'].visits['01'].locationMarks);
    expect(storedMarks).toBeUndefined();

    const bottomLabel = page.locator('.column-label[data-edge="bottom"][data-location-key="bottom:L|AN"]');
    await dragPsdcDebug(page, bottomLabel, -20);
    await expect(page.locator('.point[data-key="an-cp2-lt"]')).toHaveClass(/psdc-debug/);
    await dragPsdcDebug(page, bottomLabel, -20);
    await expect(page.locator('.point[data-key="an-cp2-lt"]')).not.toHaveClass(/psdc-debug/);
});

test('selected PSDC balancing rules remain visible until treatment crosses are balanced', async ({ page }) => {
    await createPatient(page);
    await page.evaluate(() => {
        psdc.top['L|AN'].balancingRules = [
            { name: 'upper', a: ['an-cp1-lt', 'an-cp2-lt', 'an-cp3-lt', 'an-cl-lt'], b: ['an-cp1-rt', 'an-cp2-rt'] },
            { name: 'lower', a: ['an-cp1-lt', 'an-cp2-lt'], b: ['an-cp1-rt'] }
        ];
    });

    const label = page.locator('.column-label[data-edge="top"][data-location-key="top:L|AN"]');
    await label.click();

    const crossPoint = async key => {
        await markPointGreen(page, key);
        await page.locator(`.point[data-key="${key}"]`).click();
    };

    await crossPoint('an-cp1-lt');
    const warnings = page.locator('#balance-warnings');
    await expect(warnings.locator('div')).toHaveCount(2);
    await expect(warnings).toContainText('p-s-lt · upper (1:0)');
    await expect(warnings).toContainText('p-s-lt · lower (1:0)');

    await crossPoint('an-cp1-rt');
    await crossPoint('an-cp2-lt');
    await crossPoint('an-cp3-lt');
    await expect(warnings).toBeHidden();

    await crossPoint('an-cl-lt');
    await expect(warnings.locator('div')).toHaveCount(1);
    await expect(warnings).toContainText('p-s-lt · upper (4:1)');

    await crossPoint('an-cp2-rt');
    await expect(warnings).toBeHidden();
});

test('clearing a point also removes its saved treatment result', async ({ page }) => {
    await createPatient(page);
    const key = 'an-cp1-lt';
    await markPointGreen(page, key);
    await page.locator(`.point[data-key="${key}"]`).click();
    await clearPoint(page, key);

    await expect(page.locator(`.point[data-key="${key}"] .point-treatment-result`)).toHaveText('');
    const savedPoints = await page.evaluate(() => JSON.parse(localStorage.getItem('fm-patient-record-patients'))['Test Patient'].visits['01'].points);
    expect(savedPoints[key]).toEqual({ palpation: null, treated: null, position: 'S', hand: 'K' });
});

test('row-side labels do nothing when clicked or dragged', async ({ page }) => {
    await createPatient(page);
    const label = page.locator('.row-label[data-row-name="CP1"]:not(.row-label-right)');
    const box = await label.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 30);
    await page.mouse.up();
    await expect(page.locator('#history-dialog')).toHaveCount(0);
    const history = await page.evaluate(() => JSON.parse(localStorage.getItem('fm-patient-record-patients'))['Test Patient'].visits['01'].painHistory || {});
    expect(history).toEqual({});
});

test('combined history text drives multiple segment highlights and persists', async ({ page }) => {
    await createPatient(page);
    await page.evaluate(() => {
        segmentRules.left.CP1[0].matchingPattern = [['SiPa:', 'neck'], ['unused', 'pattern']];
        segmentRules.left.CP1[1].matchingPattern = [['AN', 'CL']];
        savePatientDetails();
    });
    await page.locator('.patient-details-button').click();
    await page.locator('#history').fill('SiPa: neck\\nAN CL');
    await page.locator('#close-patient-details').click();

    const label = page.locator('.row-label[data-row-name="CP1"]:not(.row-label-right)');
    await expect(label).toHaveCSS('background-color', 'rgb(14, 165, 233)');
    await page.reload();
    await page.evaluate(() => {
        segmentRules.left.CP1[0].matchingPattern = [['SiPa:', 'neck'], ['unused', 'pattern']];
        segmentRules.left.CP1[1].matchingPattern = [['AN', 'CL']];
        applySegmentHighlights(document.querySelector('.row-label[data-row-name=\"CP1\"]:not(.row-label-right)'));
    });
    await expect(label).toHaveCSS('background-color', 'rgb(14, 165, 233)');
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('fm-patient-record-patients'))['Test Patient'].visits['01'].patientDetails);
    expect(stored.history).toBe('SiPa: neck\\nAN CL');
    expect(stored.trauma).toBeUndefined();
});

test('saves and safely renders overall treatment comments', async ({ page }) => {
    await createPatient(page);
    await page.locator('.treatment-result-button').click();
    await page.locator('#treatment-comment').fill('Improved\n![scan](https://example.test/scan.png)\n<script>alert(1)</script>');
    await page.locator('#treatment-comment-actions button[data-treatment-result="++"]').click();
    await page.locator('#toggle-treatment-comment').click();

    await expect(page.locator('#treatment-comment-display')).toContainText('Improved');
    await expect(page.locator('#treatment-comment-display img')).toHaveAttribute('src', 'https://example.test/scan.png');
    await expect(page.locator('#treatment-comment-display script')).toHaveCount(0);
    await expect(page.locator('#treatment-comment-display')).toContainText('<script>alert(1)</script>');
    const treatment = await page.evaluate(() => JSON.parse(localStorage.getItem('fm-patient-record-patients'))['Test Patient'].visits['01'].treatment);
    expect(treatment).toEqual({ result: '++', comment: 'Improved\n![scan](https://example.test/scan.png)\n<script>alert(1)</script>' });
});

test('keeps point state when switching between FMMD and FMID', async ({ page }) => {
    await createPatient(page);
    const key = 'an-cp1-lt';
    await markPointGreen(page, key);
    await switchLayout(page, 'fmid');

    await expect(page.locator(`.point[data-key="${key}"]`)).toHaveClass(/palpation-green/);
    await expect(page.locator('button[data-layout="fmid"]')).toHaveAttribute('aria-pressed', 'true');
});

test('renames and removes patients while clearing current and all visits', async ({ page }) => {
    await createPatient(page, 'Original Patient');
    await page.locator('.patient-details-button').click();
    await page.locator('#patient_name').fill('Renamed Patient');
    await page.locator('#patient_name').press('Tab');
    await page.locator('#close-patient-details').click();

    let patients = await page.evaluate(() => JSON.parse(localStorage.getItem('fm-patient-record-patients')));
    expect(patients['Original Patient']).toBeUndefined();
    expect(patients['Renamed Patient'].visits['01']).toBeDefined();

    await openStateDialog(page);
    page.once('dialog', dialog => dialog.accept());
    await page.locator('#clear-current').click();
    patients = await page.evaluate(() => JSON.parse(localStorage.getItem('fm-patient-record-patients')));
    expect(patients['Renamed Patient'].visits['01'].points['an-cp1-lt']).toEqual({ palpation: null, treated: null, position: 'S', hand: 'K' });

    await page.locator('.treatment-number-button').click();
    await page.locator('button[data-treatment-number="02"]').click();
    await page.locator('.patient-details-button').click();
    await page.locator('#occupation').fill('Designer');
    await page.locator('#close-patient-details').click();
    await openStateDialog(page);
    page.once('dialog', dialog => dialog.accept());
    await page.locator('#clear-all-visits').click();
    patients = await page.evaluate(() => JSON.parse(localStorage.getItem('fm-patient-record-patients')));
    expect(patients['Renamed Patient'].visits['1'].points['an-cp1-lt']).toEqual({ palpation: null, treated: null, position: 'S', hand: 'K' });

    await openStateDialog(page);
    page.once('dialog', dialog => dialog.accept());
    await page.locator('#remove-patient').click();
    patients = await page.evaluate(() => JSON.parse(localStorage.getItem('fm-patient-record-patients')));
    expect(patients['Renamed Patient']).toBeUndefined();
});

test('exports and imports a patient record with point state', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://127.0.0.1:4173' });
    await createPatient(page, 'Export Patient');
    await markPointGreen(page, 'an-cp1-lt');
    await openStateDialog(page);
    await page.locator('#export-json').click();
    const exported = await page.evaluate(() => navigator.clipboard.readText());

    await page.addInitScript(() => localStorage.clear());
    await page.reload();
    await page.evaluate(text => navigator.clipboard.writeText(text), exported);
    await expect(page.locator('#patient-search-options')).toBeHidden();
    await page.locator('#import-json').click();

    await expect(page.locator('.point[data-key="an-cp1-lt"]')).toHaveClass(/palpation-green/);
    await expect(page.locator('#patient_name')).toHaveValue('Export Patient');
});

test('exports and imports color-specific point lists', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://127.0.0.1:4173' });
    await createPatient(page);
    await markPoint(page, 'an-cp1-lt', 0, /palpation-yellow/);
    await markPointGreen(page, 'an-cp1-rt');
    await openStateDialog(page);
    await page.locator('#export-yellow-points').click();
    const yellowPoints = await page.evaluate(() => navigator.clipboard.readText());

    await clearPoint(page, 'an-cp1-lt');
    await openStateDialog(page);
    await page.evaluate(text => navigator.clipboard.writeText(text), yellowPoints);
    await page.locator('#import-yellow-points').click();
    await expect(page.locator('.point[data-key="an-cp1-lt"]')).toHaveClass(/palpation-yellow/);
    await expect(page.locator('.point[data-key="an-cp1-rt"]')).toHaveClass(/palpation-green/);
});

test('round-trips every point color without changing the others', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://127.0.0.1:4173' });
    await createPatient(page);
    const keys = ['an-cp1-lt', 'an-cp1-rt', 're-cp1-lt', 're-cp1-rt'];

    for (const [index, color] of Object.keys(pointColors).entries()) {
        const { deltaY, className } = pointColors[color];
        await markPoint(page, keys[index], deltaY, className);
        await openStateDialog(page);
        await page.locator(`#export-${color}-points`).click();
        const exported = await page.evaluate(() => navigator.clipboard.readText());

        if (color !== 'grey') await clearPoint(page, keys[index]);
        await openStateDialog(page);
        await page.evaluate(text => navigator.clipboard.writeText(text), exported);
        await page.locator(`#import-${color}-points`).click();
        await expect(page.locator(`.point[data-key="${keys[index]}"]`)).toHaveClass(className);
    }

    for (const [index, color] of Object.keys(pointColors).entries()) {
        await expect(page.locator(`.point[data-key="${keys[index]}"]`)).toHaveClass(pointColors[color].className);
    }
});

test('rejects malformed patient, storage, and point-list imports without changing data', async ({ page }) => {
    await createPatient(page);
    await markPointGreen(page, 'an-cp1-lt');
    await openStateDialog(page);

    for (const [button, clipboardText, expectedMessage] of [
        ['#import-json', '{invalid', 'Unable to import patient JSON'],
        ['#import-all-json', '{}', 'Unable to import storage JSON'],
        ['#import-green-points', 'not-json', 'Unable to import green points']
    ]) {
        await page.evaluate(text => { navigator.clipboard.readText = async () => text; }, clipboardText);
        const dialogPromise = page.waitForEvent('dialog');
        await page.locator(button).evaluate(element => window.setTimeout(() => element.click(), 0));
        const dialog = await dialogPromise;
        expect(dialog.message()).toContain(expectedMessage);
        await dialog.accept();
    }

    await expect(page.locator('.point[data-key="an-cp1-lt"]')).toHaveClass(/palpation-green/);
});

test('loads patients from search results without mixing their visit data', async ({ page }) => {
    await createPatient(page, 'Alpha Patient');
    await page.locator('.patient-details-button').click();
    await page.locator('#occupation').fill('Alpha role');
    await page.locator('#close-patient-details').click();

    await openStateDialog(page);
    await page.locator('#patient-search').fill('Beta Patient');
    await page.locator('#create-patient').click();
    await page.locator('.patient-details-button').click();
    await page.locator('#occupation').fill('Beta role');
    await page.locator('#close-patient-details').click();

    await openStateDialog(page);
    await page.locator('#patient-search').fill('Alpha');
    await page.locator('#patient-search-options button[role="option"]').click();
    await page.locator('.patient-details-button').click();
    await expect(page.locator('#patient_name')).toHaveValue('Alpha Patient');
    await expect(page.locator('#occupation')).toHaveValue('Alpha role');
    await page.locator('#close-patient-details').click();
});

test('exports and restores all storage with multiple patients and visits', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://127.0.0.1:4173' });
    await createPatient(page, 'Storage Alpha');
    await markPointGreen(page, 'an-cp1-lt');
    await page.locator('.treatment-number-button').click();
    await page.locator('button[data-treatment-number="02"]').click();
    await page.locator('.patient-details-button').click();
    await page.locator('#occupation').fill('Second visit');
    await page.locator('#close-patient-details').click();

    await openStateDialog(page);
    await page.locator('#patient-search').fill('Storage Beta');
    await page.locator('#create-patient').click();
    await page.locator('.patient-details-button').click();
    await page.locator('#occupation').fill('Other patient');
    await page.locator('#close-patient-details').click();
    await openStateDialog(page);
    await page.locator('#export-all-json').click();
    const exported = await page.evaluate(() => navigator.clipboard.readText());

    await page.addInitScript(() => localStorage.clear());
    await page.reload();
    await page.evaluate(text => navigator.clipboard.writeText(text), exported);
    await page.locator('#import-all-json').click();

    await expect(page.locator('#patient_name')).toHaveValue('Storage Beta');
    const patients = await page.evaluate(() => JSON.parse(localStorage.getItem('fm-patient-record-patients')));
    expect(patients['Storage Alpha'].visits['01'].points['an-cp1-lt'].palpation).toBe(2);
    expect(patients['Storage Alpha'].visits['02'].patientDetails.occupation).toBe('Second visit');
    expect(patients['Storage Beta'].visits['01'].patientDetails.occupation).toBe('Other patient');
});

test('prepares the full storage JSON for an iOS Shortcut URL', async ({ page }) => {
    await createPatient(page, 'Shortcut Patient');
    await markPointGreen(page, 'an-cp1-lt');
    await page.evaluate(() => {
        window.storageShortcutProbe = storageExportShortcutUrl();
    });

    const shortcutUrl = await page.evaluate(() => window.storageShortcutProbe);
    expect(shortcutUrl).toMatch(/^shortcuts:\/\/run-shortcut\?name=FM%20Patient%20Record%20Backup&input=text&text=/);
    const encodedPayload = new URL(shortcutUrl.replace('shortcuts://', 'https://')).searchParams.get('text');
    const payload = JSON.parse(encodedPayload);
    expect(payload['fm-patient-record-active-patient']).toBe('Shortcut Patient');
    expect(payload['fm-patient-record-active-treatment']).toBe('01');
    expect(payload['fm-patient-record-patients']['Shortcut Patient'].visits['01'].points['an-cp1-lt'].palpation).toBe(2);

    await openStateDialog(page);
    await expect(page.locator('#export-storage-shortcut')).toHaveCSS('grid-column', '1 / -1');
});

test.describe('mobile viewport', () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test('can create a patient and mark then clear a point', async ({ page }) => {
        await createPatient(page, 'Mobile Patient');
        await markPointGreen(page, 'an-cp1-lt');
        await clearPoint(page, 'an-cp1-lt');
    });
});

test('exposes labeled controls and reachable keyboard focus', async ({ page }) => {
    await page.goto('/fm-patient-record.html');
    await expect(page.locator('#state-dialog')).toHaveAttribute('aria-label', 'Patient administration');
    await expect(page.locator('#patient-search')).toHaveAttribute('aria-label', 'Patient name');
    await expect(page.locator('#create-patient')).toHaveAttribute('aria-label', 'Create patient');
    await expect(page.locator('#guide-dialog')).toHaveAttribute('aria-labelledby', 'guide-dialog-title');

    await page.locator('#patient-search').focus();
    await page.keyboard.press('Tab');
    await expect(page.locator('#create-patient')).toBeFocused();
});