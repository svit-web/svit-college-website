import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import { errorMessage } from "../src/lib/errors";
import { buildFacultyTemplateCsv, EMPLOYEE_CODE_REGEX } from "../src/lib/faculty-import";
import { todayInIndia } from "../src/lib/india-date";
import { containsPattern, exactMatchPattern } from "../src/lib/like-pattern";

afterEach(() => mock.timers.reset());

test("today is the date in India", () => {
  mock.timers.enable({ apis: ["Date"], now: new Date("2027-01-22T18:29:00Z") });
  assert.equal(todayInIndia(), "2027-01-22");
  mock.timers.setTime(new Date("2027-01-22T18:30:00Z").getTime());
  assert.equal(todayInIndia(), "2027-01-23");
});

test("search text is quoted and wildcards are taken literally", () => {
  assert.equal(containsPattern(" Tata, Ltd (Pune) "), '"%Tata, Ltd (Pune)%"');
  assert.equal(containsPattern("50%"), String.raw`"%50\\%%"`);
  assert.equal(containsPattern('a"b'), String.raw`"%a\"b%"`);
  assert.equal(exactMatchPattern("a_b"), String.raw`a\_b`);
});

test("database rules are explained in the words of the form", () => {
  const check = (name: string) =>
    errorMessage({ message: `new row for relation "x" violates check constraint "${name}"` });
  mock.method(console, "error", () => {});
  assert.match(check("event_date_check"), /end date is before the start date/);
  assert.match(check("menu_item_url_check"), /Add the address/);
  assert.match(check("center_parent_check"), /Choose the college/);
  assert.match(check("some_new_check"), /value that is not allowed/);
  mock.restoreAll();
});

test("the CSV template uses an employee code the form accepts", () => {
  const [header, row] = buildFacultyTemplateCsv("CSE").split("\r\n");
  const code = row.split(",")[header.split(",").indexOf("employee_code")];
  assert.match(code, EMPLOYEE_CODE_REGEX);
  for (const ok of ["1265-NIC", "L226-LGS", "LAA58-PO"]) assert.match(ok, EMPLOYEE_CODE_REGEX);
  for (const bad of ["EMP1234", "1265NIC", "12650-NIC", ""]) {
    assert.doesNotMatch(bad, EMPLOYEE_CODE_REGEX);
  }
});
