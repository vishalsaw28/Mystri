import { Router } from "express";
import { autocompleteCities, listSkills, searchWorkers } from "../controllers/search.controller.js";

export const searchRouter = Router();

searchRouter.get("/workers", searchWorkers);
searchRouter.get("/skills", listSkills);
searchRouter.get("/cities", autocompleteCities);
