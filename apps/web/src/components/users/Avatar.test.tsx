import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Avatar, initialsOf } from "./Avatar";

const USER_ID = "550e8400-e29b-41d4-a716-446655440001";

describe("Avatar", () => {
  it("renders initials when the user has no photo", () => {
    render(<Avatar userId={USER_ID} fullName="Stu Dent" avatarFileId={null} />);
    expect(screen.getByRole("img", { name: "Stu Dent" }).textContent).toBe("SD");
  });

  it("renders the photo when an avatar file is linked and falls back on load error", () => {
    render(
      <Avatar
        userId={USER_ID}
        fullName="Stu Dent"
        avatarFileId="99e8400-e29b-41d4-a716-446655440001"
      />,
    );
    const img = screen.getByAltText("Stu Dent's avatar") as HTMLImageElement;
    expect(img.src).toContain(`/files/avatar/${USER_ID}/content`);
    fireEvent.error(img);
    expect(screen.getByRole("img", { name: "Stu Dent" }).textContent).toBe("SD");
  });

  it("derives up to two initials", () => {
    expect(initialsOf("Asha Rani Verma")).toBe("AR");
    expect(initialsOf("madonna")).toBe("M");
    expect(initialsOf("")).toBe("");
  });
});
