import { getMenu } from "./general.service.js";

export const getMenuController = async (req, res, next) => {
  try {
    return res.status(200).json(await getMenu(req.user));
  } catch (err) {
    return next(err);
  }
};
