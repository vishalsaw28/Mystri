import express from "express";

export const imageBody = express.raw({
  type: ["image/jpeg", "image/png", "image/webp"],
  limit: "5mb",
  inflate: false
});
