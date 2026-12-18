# Accounts: product requirements (PRD)

Status: approved by the owner on 18 December 2026. Steps 1 (foundations), 2 (bills and expenses), 5 (salaries) and 6 (balances and hand-over) are built, starting with placeholder accounts (a cash box and a bank account) and a ₹10,000 approval limit, which a super admin can change.

This document describes the **Accounts** part of the staff screens: how the
Snehabandh team records every rupee that comes in and goes out (stay
payments, donations, salaries, vendor bills, everyday expenses), scans bills
and receipts with a phone, and hands clean books to the accountant (CA).
Once approved, it is built in the steps at the end, each as its own pull
request.

## 1. Why

Today the website already records **stay payments** and issues receipts.
Everything else (donations, salaries, vendor bills, petty cash) is kept on
paper, in WhatsApp or in someone's notebook. That makes it hard to:

- know how much money the home has, in cash and in each bank account;
- give donors proper 80G receipts and file the yearly donor statement;
- show trustees and auditors where the money went, with the bill for each
  payment;
- catch a payment that was made twice, or never recorded.

## 2. Goals

1. Every money movement is recorded once, in one place, with who recorded it
   and the photo of its bill or receipt.
2. Recording a bill takes under a minute on a phone: take a photo, check what
   the website read from it, save.
3. At any time, staff can see the balance of the cash box and each bank
   account, and what is still unpaid.
4. Donors get a correct 80G receipt straight away, and the yearly donor list
   for the income-tax filing (Form 10BD) is one download.
5. At month end, the accountant gets one spreadsheet and one folder of bill
   photos, with nothing missing.

## 3. Decisions already made by the owner

| Topic | Decision |
|---|---|
| Receipt scanning | Staff photograph the bill; the website **reads the vendor, date, amount and GST automatically** and fills in the form; staff check and save. Uses a paid AI reading service, roughly ₹1–2 per bill. |
| Salaries | **Record and payslips.** Keep each employee's monthly salary, record each payment with the deductions the accountant gives (PF, ESI, professional tax, TDS, advances), and produce a payslip PDF. The website does not work out tax. |
| Who handles accounts | A new **Accounts** mark for one or two staff, plus super admins. Other staff can only **upload a bill photo** for the accounts person to check. |
| Accountant hand-over | A **monthly (or yearly) spreadsheet** of every entry by category, plus a **zip of the bill photos**. No Tally file for now. |
| Donations | **Online and offline, with 80G receipts.** A public Donate page (UPI, card, net banking through Razorpay) and staff recording cash, cheque and bank-transfer donations. |
| Foreign donations | **Indian donors only.** The Donate page asks donors to confirm they are Indian citizens. (No FCRA registration.) |
| Approvals | Payments **above a limit** the owner sets (for example ₹10,000) need a super admin's approval before they are marked paid. Smaller ones are recorded directly. |
| Balances | A **cash book and bank statement matching**: every entry says which account it went through; staff count the cash monthly and upload the bank statement to tick off matching entries. |

## 4. Who uses it

| Person | What they can do |
|---|---|
| Any staff member | Photograph a bill or receipt and send it to the accounts inbox, with a short note ("Vegetables for the week, paid from cash box"). See only what they sent. |
| Accounts staff | Everything in this document except approving large payments, changing settings and seeing other staff members' salaries in detail (see below). |
| Super admin | Everything, including approving payments above the limit, setting the approval limit, the list of categories and accounts, and seeing all salaries. |
| Accountant (CA) | No sign-in at first. Gets the monthly download from a super admin. (A read-only sign-in can be added later if wanted.) |
| Donor (public) | Gives online on the Donate page and receives the 80G receipt by email. |

Salaries are sensitive: accounts staff see salary **payments** in the cash book
(as "Salaries – March"), but only super admins and accounts staff the owner
names see each employee's pay and deductions.

## 5. What it covers

### 5.1 Money in

| Kind | How it is recorded |
|---|---|
| Stay payments | Already built (Payments screen and online payment links). They appear in the cash book automatically. |
| Online donations | Donate page → Razorpay → saved automatically, with an 80G receipt emailed to the donor. |
| Offline donations | Accounts staff record cash, cheque, UPI or bank-transfer donations and print or share the 80G receipt. |
| Grants and other income | CSR grants, interest, refunds, sale of old items: recorded as "other income" with a category and, if any, the document. |

### 5.2 Money out

| Kind | How it is recorded |
|---|---|
| Vendor bills | A bill from a supplier (groceries, medicines, electricity, repairs). Saved as **unpaid** with its due date, then marked **paid** (fully or in parts) when the money goes. |
| Everyday expenses | Small payments paid on the spot, often from the cash box (auto fare, vegetables, gas cylinder). Recorded as paid straight away. |
| Salaries | Each month, one entry per employee with gross pay, deductions and net pay; a payslip PDF. |
| Advances | Salary advances and cash given to staff for shopping ("imprest"), tracked until settled with bills or deducted from salary. |
| Transfers | Money moved between accounts: cash deposited in the bank, cash withdrawn for the cash box. Not income or expense. |

### 5.3 Receipt scanning

1. Staff tap **Scan a bill**, take a photo (or choose a PDF or image from the
   phone).
2. The website sends the image to the reading service and fills in vendor,
   bill number, date, amount, GST amount and GSTIN if printed.
3. Staff check every field (wrong readings are shown, not hidden), pick the
   category and account, and save. Nothing is saved without a person
   checking it.
4. The photo is kept with the entry, privately (only accounts staff and super
   admins can open it).
5. The website warns when a bill looks like one already recorded (same vendor,
   number and amount).
6. If the reading service is down or a photo is unreadable, staff simply type
   the details; the photo is still kept.

Staff who are not accounts staff use the same **Scan a bill** button; their
bills land in an **Accounts inbox** for the accounts person to check, correct
and record.

### 5.4 Accounts and balances

- **Accounts** are the places money sits: the cash box and each bank account
  (and later, if needed, Razorpay's balance before it reaches the bank).
- Every entry names its account, so each account has a running balance.
- **Cash count:** once a month (or any time) staff enter the cash actually in
  the box; the website shows any difference from the book balance and asks
  for a note.
- **Bank statement matching:** staff upload the bank statement (the CSV or
  Excel file the bank's website gives), and the website pairs each line with
  a recorded entry by date and amount. Lines with no match are shown so they
  can be recorded (bank charges, interest, a forgotten payment).
- A month can be **closed** by a super admin once it is matched and handed to
  the accountant; closed months cannot be changed, only corrected with a new
  entry in an open month.

### 5.5 Categories

A short, plain list the owner can change, for example: Food and groceries,
Medicines and medical, Electricity and water, Gas, Staff salaries, Repairs
and maintenance, Housekeeping, Transport, Events and activities, Office and
phone, Bank charges, Donations received, Stay payments, Grants, Other income.
The accountant should confirm the list so it matches their ledgers.

### 5.6 Reports

On the existing **Reports** screen, for super admins:

- Money in and money out by category, for a month or the financial year
  (April to March).
- Balance of each account at month end.
- Unpaid bills and when they are due.
- Donations: total, by kind (online, cash, cheque, bank), number of donors.
- Salaries: total cost by month (no individual pay on this screen).

### 5.7 Hand-over to the accountant

For a chosen month or financial year, one click gives:

- a **spreadsheet** with one row per entry: date, account, category, vendor or
  donor, amount, GST, TDS, payment method, reference, who recorded it, and the
  file name of its bill photo;
- a **zip of all bill photos**, named to match the spreadsheet;
- separate sheets for donations (with what Form 10BD needs) and salaries.

## 6. Donations and 80G (law to respect)

These follow India's Income-tax Act as the owner's accountant applies it; the
accountant must confirm the details before launch.

- Each donation gets a **numbered receipt** in its own series (for example
  DON/2026-27/0001), showing Snehabandh's name, address, PAN, 80G
  registration number and its validity, the donor's name, address and PAN,
  the amount in figures and words, the date and how it was paid.
- The donor's **PAN** is asked for, because the yearly statement of donations
  (**Form 10BD**, due by 31 May) needs it. The official 80G certificate for
  donors (**Form 10BE**) is then produced on the income-tax portal after
  filing; the website can store and email those certificates.
- **Cash donations above ₹2,000** do not qualify for the 80G deduction. The
  website records them but marks the receipt "Not eligible for 80G".
- **Anonymous donations** (no name and address) are kept separately, because
  they are taxed differently above a limit. The accountant advises on this.
- Donations can be marked **corpus** (for the trust's permanent fund) or
  **general**, as the donor says; the receipt shows which.
- **Indian donors only:** the Donate page asks donors to confirm they are
  Indian citizens, and online payments from foreign cards are not accepted.

## 7. Vendor bills, GST and TDS

- If Snehabandh is **not registered for GST** (usual for a trust like this),
  GST on bills is simply part of the cost; the website still records the GST
  amount and the vendor's GSTIN, because the accountant may need them.
- **TDS** (tax deducted at source) applies to some vendor and professional
  payments above yearly limits. The website lets staff record TDS deducted on
  a payment and warns when a vendor's total for the year passes the limit the
  accountant sets in settings. It does not file TDS returns.

## 8. Salaries

- **Employee list** (super admins and named accounts staff only): name, role,
  date of joining, monthly gross salary, and whether PF, ESI and professional
  tax apply. Bank account details are **not** stored: salaries are paid from
  the bank as today, and the website records the payment.
- **Each month:** the website lists every active employee with last month's
  figures; the accounts person adjusts (leave without pay, overtime, advance
  recovery, the deductions the accountant gives), checks the totals and marks
  them paid with the date and method.
- **Payslip:** a one-page PDF per employee per month, to share on WhatsApp or
  print, like stay receipts.
- **Advances** to staff are tracked and recovered from later salaries.
- The website does **not** calculate PF, ESI, professional tax or income tax;
  the accountant (or a payroll service) gives the figures.

## 9. Safeguards

- **Approvals:** payments above the owner's limit stay "waiting for approval"
  until a super admin approves; the person who recorded a payment cannot
  approve it themselves.
- **Nothing is deleted.** A wrong entry is cancelled with a reason (as with
  stay receipts today) and a correct one recorded. Every change is in the
  change log: who, what, when.
- **Closed months** cannot be changed.
- **Duplicate warning** for bills with the same vendor, number and amount.
- **Privacy (DPDP Act):** donor PAN, address and phone, and employee salary
  details are personal data. Only the people listed in section 4 can see
  them; they never appear in web addresses, the change log or analytics.
  Donor details are kept as long as the income-tax law requires (the
  accountant confirms; usually about 8 years), then removed. The privacy
  notice is updated before the Donate page opens.
- **Bill photos** are stored privately in Snehabandh's own database storage in
  Mumbai. For reading, the image is sent to the AI reading service; the
  service chosen must not keep images or use them for training, and may
  process them outside India, so it is named in the privacy notice. Bills
  for an individual's medical treatment are not sent for reading: staff type
  those by hand.
- **Database rules** enforce who can see and change what, not just the screens.

## 10. Not included (for now)

- Working out PF, ESI, professional tax or income tax on salaries.
- Filing GST, TDS or income-tax returns (the accountant does this).
- A Tally import file (can be added if the accountant asks).
- Budgets and budget-versus-actual reports.
- Foreign (FCRA) donations.
- Paying vendors or salaries directly from the website: money is still sent
  from the bank or in cash, and recorded here.
- A sign-in for the accountant.

## 11. Costs to run

| Item | Cost |
|---|---|
| AI reading of bills | Roughly ₹1–2 per bill read. At 300 bills a month, about ₹300–600 a month. |
| Razorpay on online donations | About 2% per donation plus GST (Razorpay's standard rate; some NGOs get a lower rate on request). |
| Photo storage | Inside the Supabase plan already planned; a year of bill photos is well within it. |
| Emailed donation receipts | Within the free Resend allowance, once snehabandh.org is set up for email. |

## 12. Build order

Each step is a pull request with tests, screenshots at phone and desktop
width, and a Help page topic.

1. **Foundations** (built 18 December 2026): accounts (cash box, bank accounts), categories, the
   Accounts staff mark, the cash book with running balances, transfers, and
   stay payments flowing in automatically.
2. **Bills and expenses** (built 18 December 2026): recording vendor bills and expenses by hand, with
   photo upload, unpaid bills, part payments, approvals above the limit, the
   Accounts inbox for other staff's bills, duplicate warnings.
3. **Receipt scanning:** automatic reading of bill photos (needs the reading
   service key; see below).
4. **Donations:** offline donations with 80G receipts and the receipt series,
   then the public Donate page with Razorpay, the Form 10BD download, and the
   privacy notice update.
5. **Salaries** (built 18 December 2026; only super admins add employees or change pay, and a salary above the set pay because of overtime waits for another super admin): employee list, monthly salary run, advances, payslip PDFs.
6. **Balances and hand-over** (built 18 December 2026; bank statements are added as CSV files, and the hand-over zip is made in the browser so a year of bill photos never has to pass through the server at once; accounts totals sit on the hand-over screen rather than the Reports screen): cash counts, bank statement matching, closing a
   month, accounts reports, and the accountant's spreadsheet and photo zip.

Steps 1, 2, 5 and 6 need nothing from outside the website and can start
straight away. Step 3 needs the reading service account, and step 4 needs
the 80G details and Razorpay (see below).

## 13. Needed from the owner

To start (step 1):
- The list of bank accounts (bank name and last 4 digits only) and whether
  there is one cash box or several.
- Who should get the Accounts mark.
- The approval limit (for example ₹10,000).

Before the steps that need them:
- The category list, checked by the accountant (step 2).
- An account with the AI reading service, with a spending cap (step 3); I
  will give the exact steps.
- Snehabandh's PAN, 80G registration number and its validity dates, and
  whether corpus donations are accepted (step 4).
- The Razorpay account, also needed for online stay payments (step 4).
- The list of employees and which deductions apply to each (step 5).
- What the accountant wants in the monthly download, and whether they use
  Tally (step 6).
- Whether Snehabandh is registered for GST, and the TDS limits the accountant
  wants warnings for.
