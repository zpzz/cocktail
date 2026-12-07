package com.cocktail.drawguess;

import java.util.List;
import java.util.concurrent.ThreadLocalRandom;

/** 你画我猜词库（鸡尾酒主题 + 常见易画词）。 */
public final class WordBank {

    private static final List<String> WORDS = List.of(
            "莫吉托", "玛格丽特", "长岛冰茶", "金汤力", "威士忌酸",
            "血腥玛丽", "龙舌兰", "伏特加", "金酒", "朗姆酒",
            "柠檬片", "青柠", "薄荷叶", "樱桃", "橄榄",
            "摇酒壶", "吧匙", "量杯", "冰球", "糖浆",
            "高球杯", "马丁尼杯", "柯林杯", "铜杯", "盐边",
            "苹果", "香蕉", "西瓜", "草莓", "葡萄",
            "小猫", "小狗", "小鱼", "小鸟", "兔子",
            "房子", "汽车", "飞机", "太阳", "月亮",
            "雨伞", "眼镜", "鞋子", "帽子", "吉他"
    );

    private WordBank() {
    }

    public static String randomWord() {
        int i = ThreadLocalRandom.current().nextInt(WORDS.size());
        return WORDS.get(i);
    }
}
