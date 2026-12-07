package com.cocktail.turtlesoup;

import java.util.List;
import java.util.Optional;

final class TurtleSoupCatalog {

    private static final List<TurtleSoupPuzzle> PUZZLES = List.of(
            new TurtleSoupPuzzle(
                    "turtle-classic",
                    "海龟汤",
                    "经典",
                    "一个男人走进一家餐厅，点了一碗海龟汤。他尝了一口，突然掏出枪自杀了。请问发生了什么？",
                    "很久以前，这个男人曾和同伴在海上遇难。同伴骗他说锅里煮的是海龟汤，实际上是人肉汤，他们靠此活了下来。多年后男人在餐厅真正喝到海龟汤，发现味道完全不同，立刻明白当年吃的不是海龟，而是同伴，于是崩溃自杀。",
                    List.of(
                            "这件事和他很久以前的一段经历有关。",
                            "重点不在餐厅本身，而在「汤的味道」。",
                            "他曾经以为自己吃过海龟汤。"
                    )
            ),
            new TurtleSoupPuzzle(
                    "elevator",
                    "电梯里的男人",
                    "入门",
                    "一个男人住在十楼。每天出门坐电梯到一楼。回家时，如果电梯里有别人，他会坐到十楼；如果只有他一个人，他只坐到七楼，然后走楼梯上去。为什么？",
                    "这个男人是侏儒（个子很矮），他只能按到七楼的按钮。有其他人时，可以请对方帮忙按十楼。",
                    List.of(
                            "和他的身体条件有关。",
                            "电梯按钮的高度很重要。",
                            "他不是故意运动，也不是怕一个人坐电梯。"
                    )
            ),
            new TurtleSoupPuzzle(
                    "desert-man",
                    "沙漠中的尸体",
                    "进阶",
                    "沙漠里发现一具男尸，身边有一个包。包是完好的，里面没有任何食物或饮水。他是怎么死的？",
                    "他和同伴从失控的热气球上往下跳求生，包里本来是降落伞。他拿到的那个包是空的（或坏了），落地摔死；或者更常见版本：两人抽签决定谁跳下减轻重量，他抽中后跳下而死——包是降落伞包但已空。标准汤底：他是跳伞者，背包里的降落伞没有打开/是空包，坠亡。",
                    List.of(
                            "他不是渴死或饿死的。",
                            "「包」是关键道具。",
                            "他曾从高处落下。"
                    )
            ),
            new TurtleSoupPuzzle(
                    "bar-water",
                    "酒吧里的水",
                    "入门",
                    "一个男人走进酒吧，对酒保要了杯水。酒保突然掏出枪指向他。男人说了声「谢谢」后离开。发生了什么？",
                    "男人打嗝（或要水是为了止嗝）。酒保用枪吓他，把他的打嗝吓好了，所以他道谢离开。",
                    List.of(
                            "男人当时有生理不适。",
                            "酒保没有恶意伤害他的意图。",
                            "水和枪都是为了解决同一个问题。"
                    )
            )
    );

    private TurtleSoupCatalog() {
    }

    static List<TurtleSoupPuzzle> all() {
        return PUZZLES;
    }

    static Optional<TurtleSoupPuzzle> find(String id) {
        return PUZZLES.stream().filter(p -> p.id().equals(id)).findFirst();
    }
}
