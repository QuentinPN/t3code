import { DEFAULT_CODEDESK_PROFILE, DEFAULT_LOOK, type CodeDeskProfile } from "@t3tools/contracts";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import "~/index.css";

import { ConfirmDialogHost } from "~/components/ConfirmDialogHost";
import { __setClientSettingsForTests, getClientSettings } from "~/hooks/useSettings";
import { exportTeam } from "../../model/team";
import { render } from "../../../../test/render";
import { TeamSection } from "./TeamSection";

function useProfile(profile: CodeDeskProfile) {
  __setClientSettingsForTests({ ...DEFAULT_CLIENT_SETTINGS, codedeskProfile: profile });
}

function storedCrew() {
  const stored = getClientSettings().codedeskProfile;
  return "crew" in stored ? stored.crew : [];
}

it("adds a member, names it, marks it as the user, then removes it after confirmation", async () => {
  useProfile(DEFAULT_CODEDESK_PROFILE);
  await using screen = await render(
    <>
      <TeamSection />
      <ConfirmDialogHost />
    </>,
  );

  await userEvent.click(screen.getByRole("button", { name: "Add member" }));
  await userEvent.fill(page.getByRole("textbox", { name: "Name" }), "Ada");
  await userEvent.keyboard("{Enter}");
  await vi.waitFor(() => expect(storedCrew().map(({ name }) => name)).toEqual(["Ada"]));
  await userEvent.keyboard("{Escape}");

  await userEvent.click(screen.getByRole("button", { name: "Actions for Ada" }));
  await userEvent.click(page.getByRole("menuitem", { name: "This is me" }));
  await vi.waitFor(() => expect(storedCrew()[0]?.self).toBe(true));

  await userEvent.click(screen.getByRole("button", { name: "Actions for Ada" }));
  await userEvent.click(page.getByRole("menuitem", { name: "Remove" }));
  await userEvent.click(page.getByRole("button", { name: "Confirm", exact: true }));
  await vi.waitFor(() => expect(storedCrew()).toEqual([]));
});

it("imports an exported team after the current one, keeping a single user", async () => {
  const profile: CodeDeskProfile = {
    ...DEFAULT_CODEDESK_PROFILE,
    crew: [{ id: "ada", name: "Ada", look: DEFAULT_LOOK, self: true }],
  };
  useProfile(profile);
  await using screen = await render(<TeamSection />);

  await userEvent.click(screen.getByRole("button", { name: "Import" }));
  await userEvent.fill(page.getByRole("textbox", { name: "Team file contents" }), "not a team");
  await userEvent.click(page.getByRole("button", { name: "Import" }).last());
  await expect.element(page.getByRole("alert")).toBeVisible();
  expect(storedCrew()).toHaveLength(1);

  await userEvent.fill(
    page.getByRole("textbox", { name: "Team file contents" }),
    exportTeam(profile),
  );
  await userEvent.click(page.getByRole("button", { name: "Import" }).last());
  await vi.waitFor(() => expect(storedCrew()).toHaveLength(2));
  const [mine, imported] = storedCrew();
  expect(imported?.name).toBe("Ada");
  expect(imported?.id).not.toBe(mine?.id);
  expect(storedCrew().filter((member) => member.self)).toHaveLength(1);
});
