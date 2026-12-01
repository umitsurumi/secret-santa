import { describe, expect, it } from "vitest";
import {
  getFirstMissingRequiredField,
  parseProfile
} from "@/lib/participant-profile";

const validProfile = {
    nickname: "  小明  ",
    realName: " 王小明 ",
    phone: " 13800138000 ",
    address: " 上海市浦东新区 1 号 ",
    noteToSanta: " 想要一条围巾 ",
};

describe("parseProfile", () => {
    it("trim 必填与选填字段", () => {
        const result = parseProfile({
            ...validProfile,
            socialAccount: "  @xiaoming ",
            noteToTarget: " 圣诞快乐 ",
        });

        expect(result).toEqual({
            data: {
                nickname: "小明",
                realName: "王小明",
                phone: "13800138000",
                address: "上海市浦东新区 1 号",
                noteToSanta: "想要一条围巾",
                socialAccount: "@xiaoming",
                noteToTarget: "圣诞快乐",
            },
        });
    });

    it("必填字段为空白时拒绝", () => {
        expect(parseProfile({ ...validProfile, phone: "   " })).toEqual({
            error: "请填写所有必填字段",
        });
    });

    it("必填字段缺失返回错误", () => {
        const { noteToSanta: _noteToSanta, ...withoutNote } = validProfile;

        expect(parseProfile(withoutNote)).toEqual({
            error: "请填写所有必填字段",
        });
    });

    it("选填字段缺省、null 或空串统一为 null", () => {
        expect(parseProfile(validProfile)).toEqual({
            data: {
                nickname: "小明",
                realName: "王小明",
                phone: "13800138000",
                address: "上海市浦东新区 1 号",
                noteToSanta: "想要一条围巾",
                socialAccount: null,
                noteToTarget: null,
            },
        });

        expect(
            parseProfile({
                ...validProfile,
                socialAccount: null,
                noteToTarget: "   ",
            })
        ).toEqual({
            data: {
                nickname: "小明",
                realName: "王小明",
                phone: "13800138000",
                address: "上海市浦东新区 1 号",
                noteToSanta: "想要一条围巾",
                socialAccount: null,
                noteToTarget: null,
            },
        });
    });

    it("选填字段类型错误时拒绝", () => {
        expect(
            parseProfile({ ...validProfile, socialAccount: 123 })
        ).toEqual({ error: "选填字段格式无效" });
    });

    it("非对象请求体返回错误", () => {
        expect(parseProfile(null)).toEqual({ error: "请填写所有必填字段" });
        expect(parseProfile("bad")).toEqual({ error: "请填写所有必填字段" });
    });
});

describe("getFirstMissingRequiredField", () => {
    it("返回第一个空白或缺失的必填字段", () => {
        expect(getFirstMissingRequiredField(validProfile)).toBeNull();
        expect(
            getFirstMissingRequiredField({ ...validProfile, nickname: "   " })
        ).toBe("nickname");
        expect(
            getFirstMissingRequiredField({ ...validProfile, phone: "" })
        ).toBe("phone");
        expect(getFirstMissingRequiredField({ nickname: "小明" })).toBe(
            "realName"
        );
    });

    it("非对象输入视为缺失第一个必填字段", () => {
        expect(getFirstMissingRequiredField(null)).toBe("nickname");
        expect(getFirstMissingRequiredField("bad")).toBe("nickname");
    });
});
