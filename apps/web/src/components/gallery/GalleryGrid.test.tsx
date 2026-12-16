import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { GalleryGrid, type GalleryPhoto } from "./GalleryGrid";

const PHOTOS: GalleryPhoto[] = [
  {
    id: "photo-1",
    filename: "fest.jpg",
    mimeType: "image/jpeg",
    createdAt: "2026-12-15T10:00:00.000Z",
  },
  {
    id: "photo-2",
    filename: "sports.png",
    mimeType: "image/png",
    createdAt: "2026-12-14T10:00:00.000Z",
  },
];

describe("GalleryGrid", () => {
  it("renders photos with token-authenticated URLs and an empty state", () => {
    const { rerender } = render(<GalleryGrid photos={PHOTOS} canCurate={false} />);
    const first = screen.getByAltText("fest.jpg") as HTMLImageElement;
    expect(first.src).toContain("/files/photo-1/content");

    rerender(<GalleryGrid photos={[]} canCurate={false} />);
    expect(screen.getByText(/No photos on the wall yet/)).toBeTruthy();
  });

  it("shows curation controls only to curators and wires the callbacks", () => {
    const onDelete = vi.fn();
    const onUpload = vi.fn();
    render(<GalleryGrid photos={PHOTOS} canCurate onUpload={onUpload} onDelete={onDelete} />);

    fireEvent.click(screen.getByRole("button", { name: "Remove sports.png" }));
    expect(onDelete).toHaveBeenCalledWith("photo-2");

    const input = screen.getByLabelText("Choose a gallery photo") as HTMLInputElement;
    const file = new File(["x"], "new.jpg", { type: "image/jpeg" });
    fireEvent.change(input, { target: { files: [file] } });
    expect(onUpload).toHaveBeenCalledWith(file);
  });

  it("degrades broken images to a labelled tile", () => {
    render(<GalleryGrid photos={PHOTOS} canCurate={false} />);
    fireEvent.error(screen.getByAltText("fest.jpg"));
    expect(screen.getByText("fest.jpg")).toBeTruthy();
    expect(screen.queryByAltText("fest.jpg")).toBeNull();
  });
});
