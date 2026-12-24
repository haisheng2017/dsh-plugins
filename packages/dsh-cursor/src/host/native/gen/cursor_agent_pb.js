// Subset of Cursor's private agent protocol (`agent.v1`) used by pi-cursor-provider.
//
// Cursor does not publish this schema. Message shapes and field numbers follow the
// reverse-engineered `agent.proto` in oh-my-pi (https://github.com/can1357/oh-my-pi,
// packages/ai/src/providers/cursor/proto/agent.proto; MIT License, Copyright (c) 2025 Mario Zechner,
// (c) 2025-2026 Can Bölük, (c) 2026 Stencil Labs, Inc.),
// cut down to what this client sends and reads. Fields this file does not declare are kept
// as unknown fields by the protobuf runtime.
import { fileDesc, messageDesc } from "@bufbuild/protobuf/codegenv2";
/**
 * Describes the file cursor_agent.proto.
 */
export const file_cursor_agent = /*@__PURE__*/ fileDesc("ChJjdXJzb3JfYWdlbnQucHJvdG8SCGFnZW50LnYxIoYDChJBZ2VudENsaWVudE1lc3NhZ2USMAoLcnVuX3JlcXVlc3QYASABKAsyGS5hZ2VudC52MS5BZ2VudFJ1blJlcXVlc3RIABI6ChNleGVjX2NsaWVudF9tZXNzYWdlGAIgASgLMhsuYWdlbnQudjEuRXhlY0NsaWVudE1lc3NhZ2VIABI2ChFrdl9jbGllbnRfbWVzc2FnZRgDIAEoCzIZLmFnZW50LnYxLkt2Q2xpZW50TWVzc2FnZUgAEkkKG2V4ZWNfY2xpZW50X2NvbnRyb2xfbWVzc2FnZRgFIAEoCzIiLmFnZW50LnYxLkV4ZWNDbGllbnRDb250cm9sTWVzc2FnZUgAEj0KFGludGVyYWN0aW9uX3Jlc3BvbnNlGAYgASgLMh0uYWdlbnQudjEuSW50ZXJhY3Rpb25SZXNwb25zZUgAEjUKEGNsaWVudF9oZWFydGJlYXQYByABKAsyGS5hZ2VudC52MS5DbGllbnRIZWFydGJlYXRIAEIJCgdtZXNzYWdlIqIDChJBZ2VudFNlcnZlck1lc3NhZ2USOQoSaW50ZXJhY3Rpb25fdXBkYXRlGAEgASgLMhsuYWdlbnQudjEuSW50ZXJhY3Rpb25VcGRhdGVIABI6ChNleGVjX3NlcnZlcl9tZXNzYWdlGAIgASgLMhsuYWdlbnQudjEuRXhlY1NlcnZlck1lc3NhZ2VIABJOCh5jb252ZXJzYXRpb25fY2hlY2twb2ludF91cGRhdGUYAyABKAsyJC5hZ2VudC52MS5Db252ZXJzYXRpb25TdGF0ZVN0cnVjdHVyZUgAEjYKEWt2X3NlcnZlcl9tZXNzYWdlGAQgASgLMhkuYWdlbnQudjEuS3ZTZXJ2ZXJNZXNzYWdlSAASSQobZXhlY19zZXJ2ZXJfY29udHJvbF9tZXNzYWdlGAUgASgLMiIuYWdlbnQudjEuRXhlY1NlcnZlckNvbnRyb2xNZXNzYWdlSAASNwoRaW50ZXJhY3Rpb25fcXVlcnkYByABKAsyGi5hZ2VudC52MS5JbnRlcmFjdGlvblF1ZXJ5SABCCQoHbWVzc2FnZSIRCg9DbGllbnRIZWFydGJlYXQikQMKD0FnZW50UnVuUmVxdWVzdBJAChJjb252ZXJzYXRpb25fc3RhdGUYASABKAsyJC5hZ2VudC52MS5Db252ZXJzYXRpb25TdGF0ZVN0cnVjdHVyZRIsCgZhY3Rpb24YAiABKAsyHC5hZ2VudC52MS5Db252ZXJzYXRpb25BY3Rpb24SLQoNbW9kZWxfZGV0YWlscxgDIAEoCzIWLmFnZW50LnYxLk1vZGVsRGV0YWlscxIlCgltY3BfdG9vbHMYBCABKAsyEi5hZ2VudC52MS5NY3BUb29scxIcCg9jb252ZXJzYXRpb25faWQYBSABKAlIAIgBARIhChRjdXN0b21fc3lzdGVtX3Byb21wdBgIIAEoCUgBiAEBEjYKD3JlcXVlc3RlZF9tb2RlbBgJIAEoCzIYLmFnZW50LnYxLlJlcXVlc3RlZE1vZGVsSAKIAQFCEgoQX2NvbnZlcnNhdGlvbl9pZEIXChVfY3VzdG9tX3N5c3RlbV9wcm9tcHRCEgoQX3JlcXVlc3RlZF9tb2RlbCJqChpDb252ZXJzYXRpb25TdGF0ZVN0cnVjdHVyZRIhChlyb290X3Byb21wdF9tZXNzYWdlc19qc29uGAEgAygMEg0KBXR1cm5zGAggAygMEhEKBG1vZGUYCiABKAVIAIgBAUIHCgVfbW9kZSKLAQoSQ29udmVyc2F0aW9uQWN0aW9uEjoKE3VzZXJfbWVzc2FnZV9hY3Rpb24YASABKAsyGy5hZ2VudC52MS5Vc2VyTWVzc2FnZUFjdGlvbkgAEi8KDXJlc3VtZV9hY3Rpb24YAiABKAsyFi5hZ2VudC52MS5SZXN1bWVBY3Rpb25IAEIICgZhY3Rpb24icwoRVXNlck1lc3NhZ2VBY3Rpb24SKwoMdXNlcl9tZXNzYWdlGAEgASgLMhUuYWdlbnQudjEuVXNlck1lc3NhZ2USMQoPcmVxdWVzdF9jb250ZXh0GAIgASgLMhguYWdlbnQudjEuUmVxdWVzdENvbnRleHQiQQoMUmVzdW1lQWN0aW9uEjEKD3JlcXVlc3RfY29udGV4dBgCIAEoCzIYLmFnZW50LnYxLlJlcXVlc3RDb250ZXh0IowBCgtVc2VyTWVzc2FnZRIMCgR0ZXh0GAEgASgJEhIKCm1lc3NhZ2VfaWQYAiABKAkSOAoQc2VsZWN0ZWRfY29udGV4dBgDIAEoCzIZLmFnZW50LnYxLlNlbGVjdGVkQ29udGV4dEgAiAEBEgwKBG1vZGUYBCABKAVCEwoRX3NlbGVjdGVkX2NvbnRleHQiQwoPU2VsZWN0ZWRDb250ZXh0EjAKD3NlbGVjdGVkX2ltYWdlcxgBIAMoCzIXLmFnZW50LnYxLlNlbGVjdGVkSW1hZ2UiZgoNU2VsZWN0ZWRJbWFnZRIMCgR1dWlkGAIgASgJEhEKCW1pbWVfdHlwZRgHIAEoCRIRCgdibG9iX2lkGAEgASgMSAASDgoEZGF0YRgIIAEoDEgAQhEKD2RhdGFfb3JfYmxvYl9pZCJ0CgxNb2RlbERldGFpbHMSEAoIbW9kZWxfaWQYASABKAkSGAoQZGlzcGxheV9tb2RlbF9pZBgDIAEoCRIUCgxkaXNwbGF5X25hbWUYBCABKAkSFQoIbWF4X21vZGUYByABKAhIAIgBAUILCglfbWF4X21vZGUiYgoOUmVxdWVzdGVkTW9kZWwSEAoIbW9kZWxfaWQYASABKAkSEAoIbWF4X21vZGUYAiABKAgSLAoKcGFyYW1ldGVycxgDIAMoCzIYLmFnZW50LnYxLk1vZGVsUGFyYW1ldGVyIisKDk1vZGVsUGFyYW1ldGVyEgoKAmlkGAEgASgJEg0KBXZhbHVlGAIgASgJIjoKCE1jcFRvb2xzEi4KCW1jcF90b29scxgBIAMoCzIbLmFnZW50LnYxLk1jcFRvb2xEZWZpbml0aW9uIrIBChFNY3BUb29sRGVmaW5pdGlvbhIMCgRuYW1lGAEgASgJEhMKC2Rlc2NyaXB0aW9uGAIgASgJEhQKDGlucHV0X3NjaGVtYRgDIAEoDBIbChNwcm92aWRlcl9pZGVudGlmaWVyGAQgASgJEhEKCXRvb2xfbmFtZRgFIAEoCRIeChFpbnB1dF9zY2hlbWFfanNvbhgGIAEoCUgAiAEBQhQKEl9pbnB1dF9zY2hlbWFfanNvbiLAAQoOUmVxdWVzdENvbnRleHQSIwoFcnVsZXMYAiADKAsyFC5hZ2VudC52MS5DdXJzb3JSdWxlEigKA2VudhgEIAEoCzIbLmFnZW50LnYxLlJlcXVlc3RDb250ZXh0RW52EioKBXRvb2xzGAcgAygLMhsuYWdlbnQudjEuTWNwVG9vbERlZmluaXRpb24SMwoQbWNwX2luc3RydWN0aW9ucxgOIAMoCzIZLmFnZW50LnYxLk1jcEluc3RydWN0aW9ucyJiChFSZXF1ZXN0Q29udGV4dEVudhISCgpvc192ZXJzaW9uGAEgASgJEhcKD3dvcmtzcGFjZV9wYXRocxgCIAMoCRINCgVzaGVsbBgDIAEoCRIRCgl0aW1lX3pvbmUYCiABKAkiaAoKQ3Vyc29yUnVsZRIRCglmdWxsX3BhdGgYASABKAkSDwoHY29udGVudBgCIAEoCRImCgR0eXBlGAMgASgLMhguYWdlbnQudjEuQ3Vyc29yUnVsZVR5cGUSDgoGc291cmNlGAQgASgFIkoKDkN1cnNvclJ1bGVUeXBlEjAKBmdsb2JhbBgBIAEoCzIeLmFnZW50LnYxLkN1cnNvclJ1bGVUeXBlR2xvYmFsSABCBgoEdHlwZSIWChRDdXJzb3JSdWxlVHlwZUdsb2JhbCJXCg9NY3BJbnN0cnVjdGlvbnMSEwoLc2VydmVyX25hbWUYASABKAkSFAoMaW5zdHJ1Y3Rpb25zGAIgASgJEhkKEXNlcnZlcl9pZGVudGlmaWVyGAMgASgJIqMDChFJbnRlcmFjdGlvblVwZGF0ZRIvCgp0ZXh0X2RlbHRhGAEgASgLMhkuYWdlbnQudjEuVGV4dERlbHRhVXBkYXRlSAASNwoOdGhpbmtpbmdfZGVsdGEYBCABKAsyHS5hZ2VudC52MS5UaGlua2luZ0RlbHRhVXBkYXRlSAASPwoSdGhpbmtpbmdfY29tcGxldGVkGAUgASgLMiEuYWdlbnQudjEuVGhpbmtpbmdDb21wbGV0ZWRVcGRhdGVIABIuCgloZWFydGJlYXQYDSABKAsyGS5hZ2VudC52MS5IZWFydGJlYXRVcGRhdGVIABIvCgp0dXJuX2VuZGVkGA4gASgLMhkuYWdlbnQudjEuVHVybkVuZGVkVXBkYXRlSAASMwoMc3RlcF9zdGFydGVkGBAgASgLMhsuYWdlbnQudjEuU3RlcFN0YXJ0ZWRVcGRhdGVIABJCChR0b29sX3JlcXVlc3RzX2xpc3RlZBgbIAEoCzIiLmFnZW50LnYxLlRvb2xSZXF1ZXN0c0xpc3RlZFVwZGF0ZUgAQgkKB21lc3NhZ2UiHwoPVGV4dERlbHRhVXBkYXRlEgwKBHRleHQYASABKAkiIwoTVGhpbmtpbmdEZWx0YVVwZGF0ZRIMCgR0ZXh0GAEgASgJIjcKF1RoaW5raW5nQ29tcGxldGVkVXBkYXRlEhwKFHRoaW5raW5nX2R1cmF0aW9uX21zGAEgASgFIhEKD0hlYXJ0YmVhdFVwZGF0ZSKNAgoPVHVybkVuZGVkVXBkYXRlEhkKDGlucHV0X3Rva2VucxgBIAEoA0gAiAEBEhoKDW91dHB1dF90b2tlbnMYAiABKANIAYgBARIeChFjYWNoZV9yZWFkX3Rva2VucxgDIAEoA0gCiAEBEh8KEmNhY2hlX3dyaXRlX3Rva2VucxgEIAEoA0gDiAEBEh0KEHJlYXNvbmluZ190b2tlbnMYBSABKANIBIgBAUIPCg1faW5wdXRfdG9rZW5zQhAKDl9vdXRwdXRfdG9rZW5zQhQKEl9jYWNoZV9yZWFkX3Rva2Vuc0IVChNfY2FjaGVfd3JpdGVfdG9rZW5zQhMKEV9yZWFzb25pbmdfdG9rZW5zIhMKEVN0ZXBTdGFydGVkVXBkYXRlIi4KGFRvb2xSZXF1ZXN0c0xpc3RlZFVwZGF0ZRISCgpjYWxsX2NvdW50GAEgASgNItsBChFFeGVjU2VydmVyTWVzc2FnZRIKCgJpZBgBIAEoDRIPCgdleGVjX2lkGA8gASgJEjwKFHJlcXVlc3RfY29udGV4dF9hcmdzGAogASgLMhwuYWdlbnQudjEuUmVxdWVzdENvbnRleHRBcmdzSAASJQoIbWNwX2FyZ3MYCyABKAsyES5hZ2VudC52MS5NY3BBcmdzSAASOQoTbWNwX3N0YXRlX2V4ZWNfYXJncxgkIAEoCzIaLmFnZW50LnYxLk1jcFN0YXRlRXhlY0FyZ3NIAEIJCgdtZXNzYWdlIucBChFFeGVjQ2xpZW50TWVzc2FnZRIKCgJpZBgBIAEoDRIPCgdleGVjX2lkGA8gASgJEkAKFnJlcXVlc3RfY29udGV4dF9yZXN1bHQYCiABKAsyHi5hZ2VudC52MS5SZXF1ZXN0Q29udGV4dFJlc3VsdEgAEikKCm1jcF9yZXN1bHQYCyABKAsyEy5hZ2VudC52MS5NY3BSZXN1bHRIABI9ChVtY3Bfc3RhdGVfZXhlY19yZXN1bHQYJCABKAsyHC5hZ2VudC52MS5NY3BTdGF0ZUV4ZWNSZXN1bHRIAEIJCgdtZXNzYWdlIooBChhFeGVjQ2xpZW50Q29udHJvbE1lc3NhZ2USNwoMc3RyZWFtX2Nsb3NlGAEgASgLMh8uYWdlbnQudjEuRXhlY0NsaWVudFN0cmVhbUNsb3NlSAASKgoFdGhyb3cYAiABKAsyGS5hZ2VudC52MS5FeGVjQ2xpZW50VGhyb3dIAEIJCgdtZXNzYWdlIiMKFUV4ZWNDbGllbnRTdHJlYW1DbG9zZRIKCgJpZBgBIAEoDSJUCg9FeGVjQ2xpZW50VGhyb3cSCgoCaWQYASABKA0SDQoFZXJyb3IYAiABKAkSFwoKZXJyb3JfY29kZRgEIAEoCUgAiAEBQg0KC19lcnJvcl9jb2RlIlEKGEV4ZWNTZXJ2ZXJDb250cm9sTWVzc2FnZRIqCgVhYm9ydBgBIAEoCzIZLmFnZW50LnYxLkV4ZWNTZXJ2ZXJBYm9ydEgAQgkKB21lc3NhZ2UiHQoPRXhlY1NlcnZlckFib3J0EgoKAmlkGAEgASgNIhQKElJlcXVlc3RDb250ZXh0QXJncyKEAQoUUmVxdWVzdENvbnRleHRSZXN1bHQSMgoHc3VjY2VzcxgBIAEoCzIfLmFnZW50LnYxLlJlcXVlc3RDb250ZXh0U3VjY2Vzc0gAEi4KBWVycm9yGAIgASgLMh0uYWdlbnQudjEuUmVxdWVzdENvbnRleHRFcnJvckgAQggKBnJlc3VsdCJKChVSZXF1ZXN0Q29udGV4dFN1Y2Nlc3MSMQoPcmVxdWVzdF9jb250ZXh0GAEgASgLMhguYWdlbnQudjEuUmVxdWVzdENvbnRleHQiJAoTUmVxdWVzdENvbnRleHRFcnJvchINCgVlcnJvchgBIAEoCSLyAQoHTWNwQXJncxIMCgRuYW1lGAEgASgJEikKBGFyZ3MYAiADKAsyGy5hZ2VudC52MS5NY3BBcmdzLkFyZ3NFbnRyeRIUCgx0b29sX2NhbGxfaWQYAyABKAkSGwoTcHJvdmlkZXJfaWRlbnRpZmllchgEIAEoCRIRCgl0b29sX25hbWUYBSABKAkSIAoYc21hcnRfbW9kZV9hcHByb3ZhbF9vbmx5GAcgASgIEhkKEXNlcnZlcl9pZGVudGlmaWVyGAkgASgJGisKCUFyZ3NFbnRyeRILCgNrZXkYASABKAkSDQoFdmFsdWUYAiABKAw6AjgBIsMBCglNY3BSZXN1bHQSJwoHc3VjY2VzcxgBIAEoCzIULmFnZW50LnYxLk1jcFN1Y2Nlc3NIABIjCgVlcnJvchgCIAEoCzISLmFnZW50LnYxLk1jcEVycm9ySAASKQoIcmVqZWN0ZWQYAyABKAsyFS5hZ2VudC52MS5NY3BSZWplY3RlZEgAEjMKDnRvb2xfbm90X2ZvdW5kGAUgASgLMhkuYWdlbnQudjEuTWNwVG9vbE5vdEZvdW5kSABCCAoGcmVzdWx0IlMKCk1jcFN1Y2Nlc3MSMwoHY29udGVudBgBIAMoCzIiLmFnZW50LnYxLk1jcFRvb2xSZXN1bHRDb250ZW50SXRlbRIQCghpc19lcnJvchgCIAEoCCIZCghNY3BFcnJvchINCgVlcnJvchgBIAEoCSIyCgtNY3BSZWplY3RlZBIOCgZyZWFzb24YASABKAkSEwoLaXNfcmVhZG9ubHkYAiABKAgiOAoPTWNwVG9vbE5vdEZvdW5kEgwKBG5hbWUYASABKAkSFwoPYXZhaWxhYmxlX3Rvb2xzGAIgAygJInsKGE1jcFRvb2xSZXN1bHRDb250ZW50SXRlbRIoCgR0ZXh0GAEgASgLMhguYWdlbnQudjEuTWNwVGV4dENvbnRlbnRIABIqCgVpbWFnZRgCIAEoCzIZLmFnZW50LnYxLk1jcEltYWdlQ29udGVudEgAQgkKB2NvbnRlbnQiHgoOTWNwVGV4dENvbnRlbnQSDAoEdGV4dBgBIAEoCSIyCg9NY3BJbWFnZUNvbnRlbnQSDAoEZGF0YRgBIAEoDBIRCgltaW1lX3R5cGUYAiABKAkiQQoQTWNwU3RhdGVFeGVjQXJncxIaChJzZXJ2ZXJfaWRlbnRpZmllcnMYASADKAkSEQoJa2lja19vbmx5GAIgASgIInYKEk1jcFN0YXRlRXhlY1Jlc3VsdBIsCgdzdWNjZXNzGAEgASgLMhkuYWdlbnQudjEuTWNwU3RhdGVTdWNjZXNzSAASKAoFZXJyb3IYAiABKAsyFy5hZ2VudC52MS5NY3BTdGF0ZUVycm9ySABCCAoGcmVzdWx0IjwKD01jcFN0YXRlU3VjY2VzcxIpCgdzZXJ2ZXJzGAEgAygLMhguYWdlbnQudjEuTWNwU3RhdGVTZXJ2ZXIiHgoNTWNwU3RhdGVFcnJvchINCgVlcnJvchgBIAEoCSK9AQoOTWNwU3RhdGVTZXJ2ZXISEwoLc2VydmVyX25hbWUYASABKAkSGQoRc2VydmVyX2lkZW50aWZpZXIYAiABKAkSKgoFdG9vbHMYBSADKAsyGy5hZ2VudC52MS5NY3BUb29sRGVmaW5pdGlvbhIvCgxpbnN0cnVjdGlvbnMYBiADKAsyGS5hZ2VudC52MS5NY3BJbnN0cnVjdGlvbnMSEwoGc3RhdHVzGAcgASgJSACIAQFCCQoHX3N0YXR1cyKIAQoPS3ZTZXJ2ZXJNZXNzYWdlEgoKAmlkGAEgASgNEi4KDWdldF9ibG9iX2FyZ3MYAiABKAsyFS5hZ2VudC52MS5HZXRCbG9iQXJnc0gAEi4KDXNldF9ibG9iX2FyZ3MYAyABKAsyFS5hZ2VudC52MS5TZXRCbG9iQXJnc0gAQgkKB21lc3NhZ2UikAEKD0t2Q2xpZW50TWVzc2FnZRIKCgJpZBgBIAEoDRIyCg9nZXRfYmxvYl9yZXN1bHQYAiABKAsyFy5hZ2VudC52MS5HZXRCbG9iUmVzdWx0SAASMgoPc2V0X2Jsb2JfcmVzdWx0GAMgASgLMhcuYWdlbnQudjEuU2V0QmxvYlJlc3VsdEgAQgkKB21lc3NhZ2UiHgoLR2V0QmxvYkFyZ3MSDwoHYmxvYl9pZBgBIAEoDCI1Cg1HZXRCbG9iUmVzdWx0EhYKCWJsb2JfZGF0YRgBIAEoDEgAiAEBQgwKCl9ibG9iX2RhdGEiMQoLU2V0QmxvYkFyZ3MSDwoHYmxvYl9pZBgBIAEoDBIRCglibG9iX2RhdGEYAiABKAwiPgoNU2V0QmxvYlJlc3VsdBIjCgVlcnJvchgBIAEoCzIPLmFnZW50LnYxLkVycm9ySACIAQFCCAoGX2Vycm9yIhgKBUVycm9yEg8KB21lc3NhZ2UYASABKAki0QMKEEludGVyYWN0aW9uUXVlcnkSCgoCaWQYASABKA0SOgoYd2ViX3NlYXJjaF9yZXF1ZXN0X3F1ZXJ5GAIgASgLMhYuYWdlbnQudjEuUXVlcnlQYXlsb2FkSAASQAoeYXNrX3F1ZXN0aW9uX2ludGVyYWN0aW9uX3F1ZXJ5GAMgASgLMhYuYWdlbnQudjEuUXVlcnlQYXlsb2FkSAASOwoZc3dpdGNoX21vZGVfcmVxdWVzdF9xdWVyeRgEIAEoCzIWLmFnZW50LnYxLlF1ZXJ5UGF5bG9hZEgAEjoKGGV4YV9zZWFyY2hfcmVxdWVzdF9xdWVyeRgFIAEoCzIWLmFnZW50LnYxLlF1ZXJ5UGF5bG9hZEgAEjkKF2V4YV9mZXRjaF9yZXF1ZXN0X3F1ZXJ5GAYgASgLMhYuYWdlbnQudjEuUXVlcnlQYXlsb2FkSAASOwoZY3JlYXRlX3BsYW5fcmVxdWVzdF9xdWVyeRgHIAEoCzIWLmFnZW50LnYxLlF1ZXJ5UGF5bG9hZEgAEjkKF3dlYl9mZXRjaF9yZXF1ZXN0X3F1ZXJ5GAkgASgLMhYuYWdlbnQudjEuUXVlcnlQYXlsb2FkSABCBwoFcXVlcnkiDgoMUXVlcnlQYXlsb2FkItoDChNJbnRlcmFjdGlvblJlc3BvbnNlEgoKAmlkGAEgASgNEkMKG3dlYl9zZWFyY2hfcmVxdWVzdF9yZXNwb25zZRgCIAEoCzIcLmFnZW50LnYxLlJlamVjdGFibGVSZXNwb25zZUgAElUKIWFza19xdWVzdGlvbl9pbnRlcmFjdGlvbl9yZXNwb25zZRgDIAEoCzIoLmFnZW50LnYxLkFza1F1ZXN0aW9uSW50ZXJhY3Rpb25SZXNwb25zZUgAEkQKHHN3aXRjaF9tb2RlX3JlcXVlc3RfcmVzcG9uc2UYBCABKAsyHC5hZ2VudC52MS5SZWplY3RhYmxlUmVzcG9uc2VIABJDChtleGFfc2VhcmNoX3JlcXVlc3RfcmVzcG9uc2UYBSABKAsyHC5hZ2VudC52MS5SZWplY3RhYmxlUmVzcG9uc2VIABJCChpleGFfZmV0Y2hfcmVxdWVzdF9yZXNwb25zZRgGIAEoCzIcLmFnZW50LnYxLlJlamVjdGFibGVSZXNwb25zZUgAEkIKGndlYl9mZXRjaF9yZXF1ZXN0X3Jlc3BvbnNlGAkgASgLMhwuYWdlbnQudjEuUmVqZWN0YWJsZVJlc3BvbnNlSABCCAoGcmVzdWx0IkcKElJlamVjdGFibGVSZXNwb25zZRInCghyZWplY3RlZBgCIAEoCzITLmFnZW50LnYxLlJlamVjdGlvbkgAQggKBnJlc3VsdCIbCglSZWplY3Rpb24SDgoGcmVhc29uGAEgASgJIk0KHkFza1F1ZXN0aW9uSW50ZXJhY3Rpb25SZXNwb25zZRIrCgZyZXN1bHQYASABKAsyGy5hZ2VudC52MS5Bc2tRdWVzdGlvblJlc3VsdCJGChFBc2tRdWVzdGlvblJlc3VsdBInCghyZWplY3RlZBgDIAEoCzITLmFnZW50LnYxLlJlamVjdGlvbkgAQggKBnJlc3VsdCIjCg1CaWRpUmVxdWVzdElkEhIKCnJlcXVlc3RfaWQYASABKAkieQoRQmlkaUFwcGVuZFJlcXVlc3QSDAoEZGF0YRgBIAEoCRIrCgpyZXF1ZXN0X2lkGAIgASgLMhcuYWdlbnQudjEuQmlkaVJlcXVlc3RJZBIUCgxhcHBlbmRfc2Vxbm8YAyABKAMSEwoLZGF0YV9iaW5hcnkYBCABKAxiBnByb3RvMw");
/**
 * Describes the message agent.v1.AgentClientMessage.
 * Use `create(AgentClientMessageSchema)` to create a new message.
 */
export const AgentClientMessageSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 0);
/**
 * Describes the message agent.v1.AgentServerMessage.
 * Use `create(AgentServerMessageSchema)` to create a new message.
 */
export const AgentServerMessageSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 1);
/**
 * Describes the message agent.v1.ClientHeartbeat.
 * Use `create(ClientHeartbeatSchema)` to create a new message.
 */
export const ClientHeartbeatSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 2);
/**
 * Describes the message agent.v1.AgentRunRequest.
 * Use `create(AgentRunRequestSchema)` to create a new message.
 */
export const AgentRunRequestSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 3);
/**
 * Describes the message agent.v1.ConversationStateStructure.
 * Use `create(ConversationStateStructureSchema)` to create a new message.
 */
export const ConversationStateStructureSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 4);
/**
 * Describes the message agent.v1.ConversationAction.
 * Use `create(ConversationActionSchema)` to create a new message.
 */
export const ConversationActionSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 5);
/**
 * Describes the message agent.v1.UserMessageAction.
 * Use `create(UserMessageActionSchema)` to create a new message.
 */
export const UserMessageActionSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 6);
/**
 * Describes the message agent.v1.ResumeAction.
 * Use `create(ResumeActionSchema)` to create a new message.
 */
export const ResumeActionSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 7);
/**
 * Describes the message agent.v1.UserMessage.
 * Use `create(UserMessageSchema)` to create a new message.
 */
export const UserMessageSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 8);
/**
 * Describes the message agent.v1.SelectedContext.
 * Use `create(SelectedContextSchema)` to create a new message.
 */
export const SelectedContextSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 9);
/**
 * Describes the message agent.v1.SelectedImage.
 * Use `create(SelectedImageSchema)` to create a new message.
 */
export const SelectedImageSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 10);
/**
 * Describes the message agent.v1.ModelDetails.
 * Use `create(ModelDetailsSchema)` to create a new message.
 */
export const ModelDetailsSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 11);
/**
 * Describes the message agent.v1.RequestedModel.
 * Use `create(RequestedModelSchema)` to create a new message.
 */
export const RequestedModelSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 12);
/**
 * Describes the message agent.v1.ModelParameter.
 * Use `create(ModelParameterSchema)` to create a new message.
 */
export const ModelParameterSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 13);
/**
 * Describes the message agent.v1.McpTools.
 * Use `create(McpToolsSchema)` to create a new message.
 */
export const McpToolsSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 14);
/**
 * Describes the message agent.v1.McpToolDefinition.
 * Use `create(McpToolDefinitionSchema)` to create a new message.
 */
export const McpToolDefinitionSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 15);
/**
 * Describes the message agent.v1.RequestContext.
 * Use `create(RequestContextSchema)` to create a new message.
 */
export const RequestContextSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 16);
/**
 * Describes the message agent.v1.RequestContextEnv.
 * Use `create(RequestContextEnvSchema)` to create a new message.
 */
export const RequestContextEnvSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 17);
/**
 * Describes the message agent.v1.CursorRule.
 * Use `create(CursorRuleSchema)` to create a new message.
 */
export const CursorRuleSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 18);
/**
 * Describes the message agent.v1.CursorRuleType.
 * Use `create(CursorRuleTypeSchema)` to create a new message.
 */
export const CursorRuleTypeSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 19);
/**
 * Describes the message agent.v1.CursorRuleTypeGlobal.
 * Use `create(CursorRuleTypeGlobalSchema)` to create a new message.
 */
export const CursorRuleTypeGlobalSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 20);
/**
 * Describes the message agent.v1.McpInstructions.
 * Use `create(McpInstructionsSchema)` to create a new message.
 */
export const McpInstructionsSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 21);
/**
 * Describes the message agent.v1.InteractionUpdate.
 * Use `create(InteractionUpdateSchema)` to create a new message.
 */
export const InteractionUpdateSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 22);
/**
 * Describes the message agent.v1.TextDeltaUpdate.
 * Use `create(TextDeltaUpdateSchema)` to create a new message.
 */
export const TextDeltaUpdateSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 23);
/**
 * Describes the message agent.v1.ThinkingDeltaUpdate.
 * Use `create(ThinkingDeltaUpdateSchema)` to create a new message.
 */
export const ThinkingDeltaUpdateSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 24);
/**
 * Describes the message agent.v1.ThinkingCompletedUpdate.
 * Use `create(ThinkingCompletedUpdateSchema)` to create a new message.
 */
export const ThinkingCompletedUpdateSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 25);
/**
 * Describes the message agent.v1.HeartbeatUpdate.
 * Use `create(HeartbeatUpdateSchema)` to create a new message.
 */
export const HeartbeatUpdateSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 26);
/**
 * Describes the message agent.v1.TurnEndedUpdate.
 * Use `create(TurnEndedUpdateSchema)` to create a new message.
 */
export const TurnEndedUpdateSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 27);
/**
 * Describes the message agent.v1.StepStartedUpdate.
 * Use `create(StepStartedUpdateSchema)` to create a new message.
 */
export const StepStartedUpdateSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 28);
/**
 * Describes the message agent.v1.ToolRequestsListedUpdate.
 * Use `create(ToolRequestsListedUpdateSchema)` to create a new message.
 */
export const ToolRequestsListedUpdateSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 29);
/**
 * Describes the message agent.v1.ExecServerMessage.
 * Use `create(ExecServerMessageSchema)` to create a new message.
 */
export const ExecServerMessageSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 30);
/**
 * Describes the message agent.v1.ExecClientMessage.
 * Use `create(ExecClientMessageSchema)` to create a new message.
 */
export const ExecClientMessageSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 31);
/**
 * Describes the message agent.v1.ExecClientControlMessage.
 * Use `create(ExecClientControlMessageSchema)` to create a new message.
 */
export const ExecClientControlMessageSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 32);
/**
 * Describes the message agent.v1.ExecClientStreamClose.
 * Use `create(ExecClientStreamCloseSchema)` to create a new message.
 */
export const ExecClientStreamCloseSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 33);
/**
 * Describes the message agent.v1.ExecClientThrow.
 * Use `create(ExecClientThrowSchema)` to create a new message.
 */
export const ExecClientThrowSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 34);
/**
 * Describes the message agent.v1.ExecServerControlMessage.
 * Use `create(ExecServerControlMessageSchema)` to create a new message.
 */
export const ExecServerControlMessageSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 35);
/**
 * Describes the message agent.v1.ExecServerAbort.
 * Use `create(ExecServerAbortSchema)` to create a new message.
 */
export const ExecServerAbortSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 36);
/**
 * Describes the message agent.v1.RequestContextArgs.
 * Use `create(RequestContextArgsSchema)` to create a new message.
 */
export const RequestContextArgsSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 37);
/**
 * Describes the message agent.v1.RequestContextResult.
 * Use `create(RequestContextResultSchema)` to create a new message.
 */
export const RequestContextResultSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 38);
/**
 * Describes the message agent.v1.RequestContextSuccess.
 * Use `create(RequestContextSuccessSchema)` to create a new message.
 */
export const RequestContextSuccessSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 39);
/**
 * Describes the message agent.v1.RequestContextError.
 * Use `create(RequestContextErrorSchema)` to create a new message.
 */
export const RequestContextErrorSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 40);
/**
 * Describes the message agent.v1.McpArgs.
 * Use `create(McpArgsSchema)` to create a new message.
 */
export const McpArgsSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 41);
/**
 * Describes the message agent.v1.McpResult.
 * Use `create(McpResultSchema)` to create a new message.
 */
export const McpResultSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 42);
/**
 * Describes the message agent.v1.McpSuccess.
 * Use `create(McpSuccessSchema)` to create a new message.
 */
export const McpSuccessSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 43);
/**
 * Describes the message agent.v1.McpError.
 * Use `create(McpErrorSchema)` to create a new message.
 */
export const McpErrorSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 44);
/**
 * Describes the message agent.v1.McpRejected.
 * Use `create(McpRejectedSchema)` to create a new message.
 */
export const McpRejectedSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 45);
/**
 * Describes the message agent.v1.McpToolNotFound.
 * Use `create(McpToolNotFoundSchema)` to create a new message.
 */
export const McpToolNotFoundSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 46);
/**
 * Describes the message agent.v1.McpToolResultContentItem.
 * Use `create(McpToolResultContentItemSchema)` to create a new message.
 */
export const McpToolResultContentItemSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 47);
/**
 * Describes the message agent.v1.McpTextContent.
 * Use `create(McpTextContentSchema)` to create a new message.
 */
export const McpTextContentSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 48);
/**
 * Describes the message agent.v1.McpImageContent.
 * Use `create(McpImageContentSchema)` to create a new message.
 */
export const McpImageContentSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 49);
/**
 * Describes the message agent.v1.McpStateExecArgs.
 * Use `create(McpStateExecArgsSchema)` to create a new message.
 */
export const McpStateExecArgsSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 50);
/**
 * Describes the message agent.v1.McpStateExecResult.
 * Use `create(McpStateExecResultSchema)` to create a new message.
 */
export const McpStateExecResultSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 51);
/**
 * Describes the message agent.v1.McpStateSuccess.
 * Use `create(McpStateSuccessSchema)` to create a new message.
 */
export const McpStateSuccessSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 52);
/**
 * Describes the message agent.v1.McpStateError.
 * Use `create(McpStateErrorSchema)` to create a new message.
 */
export const McpStateErrorSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 53);
/**
 * Describes the message agent.v1.McpStateServer.
 * Use `create(McpStateServerSchema)` to create a new message.
 */
export const McpStateServerSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 54);
/**
 * Describes the message agent.v1.KvServerMessage.
 * Use `create(KvServerMessageSchema)` to create a new message.
 */
export const KvServerMessageSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 55);
/**
 * Describes the message agent.v1.KvClientMessage.
 * Use `create(KvClientMessageSchema)` to create a new message.
 */
export const KvClientMessageSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 56);
/**
 * Describes the message agent.v1.GetBlobArgs.
 * Use `create(GetBlobArgsSchema)` to create a new message.
 */
export const GetBlobArgsSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 57);
/**
 * Describes the message agent.v1.GetBlobResult.
 * Use `create(GetBlobResultSchema)` to create a new message.
 */
export const GetBlobResultSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 58);
/**
 * Describes the message agent.v1.SetBlobArgs.
 * Use `create(SetBlobArgsSchema)` to create a new message.
 */
export const SetBlobArgsSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 59);
/**
 * Describes the message agent.v1.SetBlobResult.
 * Use `create(SetBlobResultSchema)` to create a new message.
 */
export const SetBlobResultSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 60);
/**
 * Describes the message agent.v1.Error.
 * Use `create(ErrorSchema)` to create a new message.
 */
export const ErrorSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 61);
/**
 * Describes the message agent.v1.InteractionQuery.
 * Use `create(InteractionQuerySchema)` to create a new message.
 */
export const InteractionQuerySchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 62);
/**
 * Describes the message agent.v1.QueryPayload.
 * Use `create(QueryPayloadSchema)` to create a new message.
 */
export const QueryPayloadSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 63);
/**
 * Describes the message agent.v1.InteractionResponse.
 * Use `create(InteractionResponseSchema)` to create a new message.
 */
export const InteractionResponseSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 64);
/**
 * Describes the message agent.v1.RejectableResponse.
 * Use `create(RejectableResponseSchema)` to create a new message.
 */
export const RejectableResponseSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 65);
/**
 * Describes the message agent.v1.Rejection.
 * Use `create(RejectionSchema)` to create a new message.
 */
export const RejectionSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 66);
/**
 * Describes the message agent.v1.AskQuestionInteractionResponse.
 * Use `create(AskQuestionInteractionResponseSchema)` to create a new message.
 */
export const AskQuestionInteractionResponseSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 67);
/**
 * Describes the message agent.v1.AskQuestionResult.
 * Use `create(AskQuestionResultSchema)` to create a new message.
 */
export const AskQuestionResultSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 68);
/**
 * Describes the message agent.v1.BidiRequestId.
 * Use `create(BidiRequestIdSchema)` to create a new message.
 */
export const BidiRequestIdSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 69);
/**
 * Describes the message agent.v1.BidiAppendRequest.
 * Use `create(BidiAppendRequestSchema)` to create a new message.
 */
export const BidiAppendRequestSchema = /*@__PURE__*/ messageDesc(file_cursor_agent, 70);
//# sourceMappingURL=cursor_agent_pb.js.map