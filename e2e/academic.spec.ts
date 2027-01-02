import {test,expect} from "@playwright/test";
test("morning brief, attendance and academic records survive a reload",async({page})=>{
  await page.goto("/");
  await page.getByRole("button",{name:"Try it with made-up data"}).click();
  await page.getByText("My day at a glance").click();
  await expect(page.locator(".brief")).toContainText("Tuition outstanding");
  await page.locator(".brief button").filter({hasText:"No attendance recorded"}).first().click();
  await page.locator("summary").filter({hasText:"Attendance"}).click();
  await page.getByText("Add entry",{exact:true}).first().click();
  await page.getByRole("dialog").getByRole("button",{name:"Save",exact:true}).click();
  await expect(page.getByText(/1\/1 attended/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/1\/1 attended/)).toBeVisible();
  await page.goto("/#workspace");
  await page.locator("summary").filter({hasText:"Supervisor meetings"}).click();
  await page.locator("details[open]").getByText("Add entry").click();
  await page.getByLabel("Next actions").fill("Compare baseline scores");
  await page.getByRole("dialog").getByRole("button",{name:"Save",exact:true}).click();
  await expect(page.locator(".entry")).toContainText("Compare baseline scores");
  await page.goto("/#today");
  await page.getByText("My day at a glance").click();
  await expect(page.locator(".brief")).toContainText("Compare baseline scores");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});

test("encrypted local history opens a validated restore preview",async({page})=>{
  await page.goto("/");
  await page.getByRole("button",{name:"Try it with made-up data"}).click();
  await page.getByText("My day at a glance").waitFor();
  await page.goto("/#backup");
  await page.getByText("Encrypted copies",{exact:true}).click();
  await page.getByLabel("Backup password").fill("demo password only");
  await page.getByText("Start copies for this session").click();
  await page.getByText("Stop automatic copies").waitFor();
  await page.getByLabel("Backup password").fill("demo password only");
  await page.getByRole("button",{name:/^Preview [0-9]/}).click();
  await expect(page.getByRole("dialog")).toContainText("Restore this backup?");
  await page.getByText("Recover individual records").click();
  await expect(page.getByRole("dialog")).toContainText("No differences");
});

test("personal screen lock survives reopening and accepts the passphrase",async({page})=>{
  await page.goto("/");
  await page.getByRole("button",{name:"Start",exact:true}).click();
  await page.getByText("Master’s or research").click();
  await page.getByText("My day at a glance").waitFor();
  await page.goto("/#more");
  await page.getByText(/Privacy screen/).click();
  await page.getByLabel(/New passphrase/).fill("privacy test only");
  await page.getByLabel("Repeat passphrase").fill("privacy test only");
  await page.getByText("Enable lock").click();
  await page.getByText("Lock now").click();
  await expect(page.getByText("UpGrade is locked")).toBeVisible();
  await page.reload();
  await page.getByLabel("Passphrase").fill("privacy test only");
  await page.getByText("Unlock",{exact:true}).click();
  await expect(page.getByText(/Privacy screen/)).toBeVisible();
});

test("study timer and calendar fit narrow and wide displays",async({page})=>{
  await page.goto("/");
  await page.getByText("Try it with made-up data").click();
  await page.getByText("My day at a glance").waitFor();
  for(const [width,height] of [[320,568],[844,390],[768,1024],[1440,900]]){
    await page.setViewportSize({width,height});
    await page.goto("/#tools");
    await page.getByText("Start focus").click();
    await page.getByText("Discard session").click();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
    await page.goto("/#calendar");
    await page.getByText("Show week",{exact:true}).click();
    await expect(page.locator(".month button")).toHaveCount(7);
    await page.getByLabel("Next period").click();
    await page.getByText("Show month",{exact:true}).click();
    await expect(page.locator(".month button")).toHaveCount(42);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
  }
});
