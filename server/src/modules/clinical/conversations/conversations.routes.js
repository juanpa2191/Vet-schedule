// Bandeja de WhatsApp (ADR-0023, "Autorización"): ver, contestar y gestionar, los tres perfiles;
// conectar y desconectar el número, el Administrador. get_account va con el permiso de ver: la bandeja
// necesita saber si hay número conectado y si es el simulado. simulate_inbound va con el de contestar
// y solo funciona con la cuenta simulada y fuera de producción.
import express from "express";
import { verifyToken } from "../../../common/middlewares/authjwt.middleware.js";
import { requirePermission } from "../../../common/middlewares/requirePermission.middleware.js";
import { validate } from "../../../common/middlewares/validate.middleware.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";
import {
  assignConversationSchema,
  connectAccountSchema,
  conversationActionSchema,
  conversationQuerySchema,
  findConversationSchema,
  linkConversationSchema,
  messageFileSchema,
  paginationConversationsSchema,
  retryMessageSchema,
  sendMessageSchema,
  sendResumeTemplateSchema,
  simulateInboundSchema,
} from "./conversations.validation.js";
import {
  assigneesSelectController,
  assignConversationController,
  closeConversationController,
  connectAccountController,
  disconnectAccountController,
  findConversationController,
  getAccountController,
  getConversationController,
  linkConversationController,
  messageFileController,
  paginationConversationsController,
  reopenConversationController,
  retryMessageController,
  sendMessageController,
  sendResumeTemplateController,
  simulateInboundController,
  unreadCountController,
} from "./conversations.controller.js";

const P = PERMISSIONS.clinical.conversations;
const routes = express.Router();

routes.post("/pagination_conversations", verifyToken, requirePermission(P.view), paginationConversationsSchema, validate, paginationConversationsController);
routes.get("/get_conversation", verifyToken, requirePermission(P.view), conversationQuerySchema, validate, getConversationController);
routes.get("/unread_count", verifyToken, requirePermission(P.view), unreadCountController);
routes.get("/find_conversation", verifyToken, requirePermission(P.view), findConversationSchema, validate, findConversationController);
routes.get("/message_file", verifyToken, requirePermission(P.view), messageFileSchema, validate, messageFileController);
routes.get("/get_assignees_select", verifyToken, requirePermission(P.view), assigneesSelectController);
routes.post("/send_message", verifyToken, requirePermission(P.reply), sendMessageSchema, validate, sendMessageController);
routes.put("/retry_message", verifyToken, requirePermission(P.reply), retryMessageSchema, validate, retryMessageController);
routes.post("/send_resume_template", verifyToken, requirePermission(P.reply), sendResumeTemplateSchema, validate, sendResumeTemplateController);
routes.post("/simulate_inbound", verifyToken, requirePermission(P.reply), simulateInboundSchema, validate, simulateInboundController);
routes.put("/link_conversation", verifyToken, requirePermission(P.manage), linkConversationSchema, validate, linkConversationController);
routes.put("/assign_conversation", verifyToken, requirePermission(P.manage), assignConversationSchema, validate, assignConversationController);
routes.put("/close_conversation", verifyToken, requirePermission(P.manage), conversationActionSchema, validate, closeConversationController);
routes.put("/reopen_conversation", verifyToken, requirePermission(P.manage), conversationActionSchema, validate, reopenConversationController);
routes.get("/get_account", verifyToken, requirePermission(P.view), getAccountController);
routes.post("/connect_account", verifyToken, requirePermission(P.settings), connectAccountSchema, validate, connectAccountController);
routes.put("/disconnect_account", verifyToken, requirePermission(P.settings), disconnectAccountController);

export default routes;
